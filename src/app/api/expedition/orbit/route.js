import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { getRequestUser } from "@/lib/auth-utils";
import { buildCvFromProfile } from "@/lib/cv-generator";

export const dynamic = "force-dynamic";

export async function GET() {
  const logs = adminDb.collection("expedition_logs");
  const [accounts, orbit, origins, beacons] = await Promise.all([
    adminDb.collection("users").count().get(), logs.where("signal", "==", true).count().get(),
    logs.where("originLogged", "==", true).count().get(), logs.where("beacon", "==", true).limit(36).get(),
  ]);
  const pilots = await Promise.all(beacons.docs.map(async doc => {
    const [user, cv, learning] = await adminDb.getAll(...["users","go_cvs","omnivore_progress"].map(name => adminDb.collection(name).doc(doc.id)));
    if (user.data()?.profilePrivacy !== "public" || cv.data()?.status !== "active" || cv.data()?.visibility_public !== true) return null;
    return { id: doc.id, name: user.data()?.username || "GO explorer", planet: doc.data().planet,
      stage: learning.data()?.completedLessons?.length ? "Learning mission completed" : "Passport active" };
  }));
  return NextResponse.json({ accounts: accounts.data().count, orbit: orbit.data().count, origins: origins.data().count, pilots: pilots.filter(Boolean) },
    {headers: {"Cache-Control":"no-store"}});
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
