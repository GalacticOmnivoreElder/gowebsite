import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { getRequestUser } from "@/lib/auth-utils";
import { buildCvFromProfile } from "@/lib/cv-generator";

import { galaxyName, isGalaxyProfilePublic, publicGalaxyBio } from "@/lib/expedition-galaxy.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const users = adminDb.collection("users");
  const cvs = adminDb.collection("go_cvs");
  const logs = adminDb.collection("expedition_logs");
  const publicFields = ["username", "skills", "profilePrivacy", "bio", "profileEditedAt", "isTest", "isTestAccount", "accountType"];
  const [publicUsers, visibleCvs, beacons] = await Promise.all([
    users.where("profilePrivacy", "==", "public").select(...publicFields).get(),
    cvs.where("visibility_public", "==", true).select("visibility_public", "status").get(),
    logs.where("beacon", "==", true).select("planet").get(),
  ]);
  const userMap = new Map(publicUsers.docs.map(doc => [doc.id, doc]));
  const cvMap = new Map(visibleCvs.docs.filter(doc => doc.data().status === "active").map(doc => [doc.id, doc]));
  async function getFields(collection, ids, fieldMask) {
    const docs = [];
    for (let i = 0; i < ids.length; i += 100) {
      docs.push(...await adminDb.getAll(...ids.slice(i, i + 100).map(id => collection.doc(id)), { fieldMask }));
    }
    return docs.filter(doc => doc.exists);
  }
  const [additionalUsers, additionalCvs] = await Promise.all([
    getFields(users, [...cvMap.keys()].filter(id => !userMap.has(id)), publicFields),
    getFields(cvs, [...userMap.keys()].filter(id => !cvMap.has(id)), ["visibility_public", "status"]),
  ]);
  for (const doc of additionalUsers) userMap.set(doc.id, doc);
  for (const doc of additionalCvs) cvMap.set(doc.id, doc);
  const planets = new Map(beacons.docs.map(doc => [doc.id, doc.data().planet]));
  const eligible = [...userMap.values()].filter(doc => isGalaxyProfilePublic(doc.data(), cvMap.get(doc.id)?.data()));
  const identities = new Map();
  for (let i = 0; i < eligible.length; i += 100) {
    const { users: accounts } = await adminAuth.getUsers(eligible.slice(i, i + 100).map(doc => ({ uid: doc.id })));
    for (const account of accounts) identities.set(account.uid, account);
  }
  const pilots = eligible.flatMap(doc => {
    const user = doc.data();
    const cv = cvMap.get(doc.id)?.data();
    const name = galaxyName(user, cv, identities.get(doc.id));
    if (!name) return [];
    const planet = planets.get(doc.id);
    return [{
      id: doc.id,
      name,
      bio: publicGalaxyBio(user),
      skills: Array.isArray(user.skills) ? user.skills.filter(skill => typeof skill === "string" && skill.trim()).slice(0, 12) : [],
      planet: user.profilePrivacy === "public" && cv && typeof planet === "string" ? planet : null,
    }];
  }).sort((a,b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return NextResponse.json({ pilots }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({}, {status:401});
  const input = await request.json().catch(() => null);
  const fields = ["planet","story","goal"];
  if (!fields.every((key,i) => typeof input?.[key] === "string" && input[key].trim() && input[key].length <= [48,350,160][i]))
    return NextResponse.json({error:"Enter a planet, origin story and mission."},{status:400});
  const [planet,story,goal] = fields.map(key => input[key].trim());
  const log = adminDb.collection("expedition_logs").doc(user.uid);
  const cv = adminDb.collection("go_cvs").doc(user.uid);
  await adminDb.runTransaction(async tx => {
    const [existing, profile] = await tx.getAll(cv, adminDb.collection("user_profiles").doc(user.uid));
    const facts = profile.data() || {};
    const summary = "From " + planet + ". " + story + " My mission: " + goal;
    const section = {section_type:"summary",title:"Expedition origin", expeditionOrigin:true,content_json:{text:summary}};
    const old = existing.data() || {};
    const draft = existing.exists ? {} : {...buildCvFromProfile({...facts, about_me:story, current_goal:goal}), user_id:user.uid,
      status:"draft", visibility_public:false, visibility_project_creators:false, visibility_job_matching:false, created_at:new Date()};
    const sections = old.sections || draft.sections || [];
    tx.set(cv,{...draft, sections:[...sections.filter(item => !item.expeditionOrigin),section], updated_at:new Date()},{merge:true});
    tx.set(log,{planet,story,goal,originLogged:true,beacon:input.beacon === true},{merge:true});
  });
  return NextResponse.json({ok:true});
}
