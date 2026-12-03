"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Eye, FileText, MessageSquare, ShieldAlert, Trash2, XCircle } from "lucide-react";
import { auth } from "@/firebase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const deletableMentorStatuses = new Set(["draft", "submitted", "needs_information", "rejected", "archived"]);
const mentorReviewOptions = ["approved", "needs_information", "rejected", "paused", "suspended", "archived"];
const requestReviewOptions = ["under_review", "needs_information", "ready_for_suggestions", "no_match_available", "closed"];
const labelStatus = (value) => String(value || "unknown").replaceAll("_", " ");
const defaultMentorDecision = (status) => status === "submitted" ? "approved" : mentorReviewOptions.includes(status) ? status : "needs_information";
const formatDateTime = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
};
const applicationText = (value) => {
  if (Array.isArray(value)) return value.length ? value.join(", ") : "Not provided";
  if (value === null || value === undefined || String(value).trim() === "") return "Not provided";
  return String(value);
};

function ApplicationDetailField({ label, value, multiline = false }) {
  return (
    <div className="rounded-md border bg-muted/20 p-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`mt-1 text-sm ${multiline ? "whitespace-pre-wrap break-words" : "break-words"}`}>{applicationText(value)}</dd>
    </div>
  );
}

export function MentorshipAdminWorkspace() {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [mentorDecisions, setMentorDecisions] = useState({});
  const [requestDecisions, setRequestDecisions] = useState({});
  const [suggestions, setSuggestions] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [applicationTarget, setApplicationTarget] = useState(null);
  const [requestTarget, setRequestTarget] = useState(null);

  const call = useCallback(async (options = {}) => {
    const token = await auth.currentUser?.getIdToken();
    return fetch("/api/admin/mentorships", {
      ...options,
      headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
  }, []);

  const load = useCallback(async () => {
    const response = await call();
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Mentorship operations could not be loaded.");
    setData(result);
  }, [call]);

  useEffect(() => { load().catch((error) => setMessage(error.message)); }, [load]);

  const act = async (body, success) => {
    setBusy(true);
    setMessage("");
    try {
      const response = await call({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Admin update could not be saved.");
      setMessage(success);
      await load();
      return true;
    } catch (error) {
      setMessage(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !deleteReason.trim()) return;
    const deleted = await act(
      { action: "delete_mentor_application", userId: deleteTarget.id, reason: deleteReason.trim() },
      "Mentor application deleted and the applicant's mentor status reset."
    );
    if (deleted) {
      setDeleteTarget(null);
      setDeleteReason("");
    }
  };

  if (!data) return <p className="py-10 text-center text-muted-foreground">Loading mentorship operations…</p>;

  const metric = (label, value) => (
    <Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-semibold">{value}</p></CardContent></Card>
  );

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold uppercase text-primary">Mentorship operations</p>
        <h1 className="mt-2 text-3xl font-bold">Mentorship operations</h1>
        <p className="mt-2 max-w-3xl text-muted-foreground">Review mentor applicants, route member requests, monitor capacity, and handle private program operations.</p>
      </div>
      {message ? <p role="status" className="rounded-md border p-3 text-sm">{message}</p> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metric("Approved mentors", data.counts.approvedMentors)}
        {metric("Available capacity", `${Math.max(0, data.counts.totalMentorCapacity - data.counts.activeMentorships)}/${data.counts.totalMentorCapacity}`)}
        {metric("Requests awaiting review", data.counts.requestsAwaitingReview)}
        {metric("Staff attention", data.counts.engagementsRequiringAttention + (data.alerts?.filter((item) => item.status === "open").length || 0))}
      </div>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Mentor applications</h2>
        <div className="space-y-3">
          {data.mentorApplications.map((item) => {
            const currentStatus = item.application?.status || item.profile?.status || "draft";
            const selectedDecision = mentorDecisions[item.id] || defaultMentorDecision(currentStatus);
            const publicDirectoryReady = item.publicDirectoryReady === true;
            const schedulingBlocked = ["rejected", "suspended", "archived"].includes(currentStatus);
            return (
              <Card key={item.id}>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{item.profile?.displayName || item.application?.displayName || item.id}</p>
                      <p className="text-sm text-muted-foreground">{item.profile?.professionalHeadline || "No professional headline"} · {labelStatus(currentStatus)}</p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Badge variant={currentStatus === "approved" ? "success" : currentStatus === "submitted" ? "default" : "outline"}>{labelStatus(item.profile?.status || currentStatus)}</Badge>
                      {publicDirectoryReady ? <Badge variant="success"><Eye className="mr-1 h-3 w-3" />Live on directory</Badge> : item.profile?.status === "approved" ? <Badge variant="outline"><ShieldAlert className="mr-1 h-3 w-3" />Not live</Badge> : null}
                    </div>
                  </div>
                  {item.profile ? <p className="text-sm">Expertise: {(item.profile.areasOfExpertise || []).join(", ") || "not provided"} · Capacity: {item.profile.maximumActiveMentees || 0} · Languages: {(item.profile.languages || []).join(", ") || "not provided"}</p> : null}
                  {!publicDirectoryReady && item.publicDirectoryBlockers?.length ? <p className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">Not live because:</span> {item.publicDirectoryBlockers.join("; ")}.</p> : null}
                  {item.profile?.internalReviewNotes ? <p className="rounded-md bg-muted p-3 text-sm">Private notes: {item.profile.internalReviewNotes}</p> : null}

                  <div className="flex flex-wrap items-center gap-3 border-t pt-3">
                    <Button type="button" variant="outline" size="sm" aria-expanded={applicationTarget?.id === item.id} onClick={() => setApplicationTarget((current) => current?.id === item.id ? null : item)}><FileText className="mr-2 h-4 w-4" />Open full application</Button>
                    {item.application?.schedulingInviteSentAt ? <p className="text-xs text-muted-foreground">Scheduling email last sent {formatDateTime(item.application.schedulingInviteSentAt)} · {item.application.schedulingInviteCount || 0} sent</p> : <p className="text-xs text-muted-foreground">No scheduling email sent yet.</p>}
                  </div>

                  {applicationTarget?.id === item.id ? (
                    <section aria-label="Full mentor application" className="space-y-6 rounded-md border bg-background p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-semibold">Full mentor application</h3>
                          <p className="mt-1 text-sm text-muted-foreground">Review the complete submission from {applicationTarget?.profile?.displayName || applicationTarget?.id || "this applicant"}.</p>
                        </div>
                        <Button type="button" variant="outline" size="sm" onClick={() => setApplicationTarget(null)}>Close application</Button>
                      </div>
          {applicationTarget?.profile ? (
            <div className="space-y-6">
              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Profile and experience</h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <ApplicationDetailField label="Name" value={applicationTarget.profile.displayName} />
                  <ApplicationDetailField label="Professional headline" value={applicationTarget.profile.professionalHeadline} />
                  <ApplicationDetailField label="Experience level" value={applicationTarget.profile.experienceLevel} />
                  <ApplicationDetailField label="Experience years" value={applicationTarget.profile.experienceYears} />
                  <ApplicationDetailField label="Areas of expertise" value={applicationTarget.profile.areasOfExpertise} />
                  <ApplicationDetailField label="Supported disciplines" value={applicationTarget.profile.supportedDisciplines} />
                  <ApplicationDetailField label="Tools and technologies" value={applicationTarget.profile.toolsAndTechnologies} />
                  <ApplicationDetailField label="Languages" value={applicationTarget.profile.languages} />
                  <ApplicationDetailField label="Time zone" value={applicationTarget.profile.timeZone} />
                  <ApplicationDetailField label="Available formats" value={applicationTarget.profile.availableFormats} />
                  <ApplicationDetailField label="Preferred mentee levels" value={applicationTarget.profile.preferredMenteeLevels} />
                  <ApplicationDetailField label="Maximum active mentees" value={applicationTarget.profile.maximumActiveMentees} />
                </dl>
                <div className="mt-3 grid gap-3">
                  <ApplicationDetailField label="Biography" value={applicationTarget.profile.biography} multiline />
                  <ApplicationDetailField label="General availability" value={applicationTarget.profile.generalAvailability} multiline />
                  <ApplicationDetailField label="Mentorship topics" value={applicationTarget.profile.mentorshipTopics} multiline />
                  <ApplicationDetailField label="Topics not offered" value={applicationTarget.profile.topicsNotOffered} multiline />
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Applicant messages and safeguards</h3>
                <dl className="grid gap-3">
                  <ApplicationDetailField label="Message shown to the applicant" value={applicationTarget.application?.customerMessage || applicationTarget.profile.customerMessage} multiline />
                  <ApplicationDetailField label="Accessibility information" value={applicationTarget.profile.accessibilityInformation} multiline />
                  <ApplicationDetailField label="Conflict of interest declaration" value={applicationTarget.profile.conflictOfInterestDeclaration} multiline />
                  <ApplicationDetailField label="Private staff notes" value={applicationTarget.profile.internalReviewNotes} multiline />
                </dl>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Portfolio and review metadata</h3>
                {Array.isArray(applicationTarget.profile.evidenceLinks) && applicationTarget.profile.evidenceLinks.length ? (
                  <div className="mb-3 rounded-md border bg-muted/20 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Portfolio links</p>
                    <ul className="mt-2 space-y-1 text-sm">
                      {applicationTarget.profile.evidenceLinks.map((link, index) => { const url = typeof link === "string" ? link : link.url; return <li key={`${url}-${index}`}><a className="break-all text-primary underline" href={url} target="_blank" rel="noreferrer">{typeof link === "string" ? link : link.label || url}</a></li>; })}
                    </ul>
                  </div>
                ) : <p className="mb-3 rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">No portfolio links provided.</p>}
                <dl className="grid gap-3 sm:grid-cols-2">
                  <ApplicationDetailField label="Application status" value={labelStatus(applicationTarget.application?.status || applicationTarget.profile.status)} />
                  <ApplicationDetailField label="Public profile consent" value={applicationTarget.profile.publicProfileConsent ? "Confirmed" : "Not confirmed"} />
                  <ApplicationDetailField label="Conduct version" value={applicationTarget.profile.conductVersion} />
                  <ApplicationDetailField label="Terms version" value={applicationTarget.profile.termsVersion} />
                  <ApplicationDetailField label="Submitted" value={formatDateTime(applicationTarget.application?.submittedAt || applicationTarget.profile.submittedAt)} />
                  <ApplicationDetailField label="Last updated" value={formatDateTime(applicationTarget.application?.updatedAt || applicationTarget.profile.updatedAt)} />
                  <ApplicationDetailField label="Scheduling email last sent" value={formatDateTime(applicationTarget.application?.schedulingInviteSentAt)} />
                  <ApplicationDetailField label="Scheduling emails sent" value={applicationTarget.application?.schedulingInviteCount || 0} />
                </dl>
              </section>
            </div>
          ) : <p className="text-sm text-muted-foreground">No profile text was submitted.</p>}
                    </section>
                  ) : null}

                  <div className="rounded-md border border-primary/25 bg-primary/5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">Review action</p>
                        <p className="mt-1 text-xs text-muted-foreground">Approval validates the profile and publishes it to the member-facing mentor directory.</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" disabled={busy || schedulingBlocked} onClick={() => act({ action: "send_mentor_scheduling_email", userId: item.id }, item.application?.schedulingInviteSentAt ? "Scheduling email resent to the applicant." : "Scheduling email sent to the applicant.")}><CalendarClock className="mr-2 h-4 w-4" />{item.application?.schedulingInviteSentAt ? "Resend scheduling email" : "Email scheduling link"}</Button>
                        {currentStatus === "approved" ? <Button variant="outline" disabled={busy || publicDirectoryReady} onClick={() => act({ action: "publish_mentor", userId: item.id }, "Mentor published to the public directory.")}><Eye className="mr-2 h-4 w-4" />Publish to directory</Button> : <Button disabled={busy} onClick={() => act({ action: "review_mentor", userId: item.id, decision: "approved", customerMessage: mentorDecisions[`${item.id}:message`] || "", internalNotes: mentorDecisions[`${item.id}:notes`] || "" }, "Mentor approved and published to the directory.")}><CheckCircle2 className="mr-2 h-4 w-4" />Approve & publish</Button>}
                        <Button variant="outline" disabled={busy} onClick={() => act({ action: "review_mentor", userId: item.id, decision: "needs_information", customerMessage: mentorDecisions[`${item.id}:message`] || "", internalNotes: mentorDecisions[`${item.id}:notes`] || "" }, "Information request sent to the applicant.")}><MessageSquare className="mr-2 h-4 w-4" />Request info</Button>
                        <Button variant="destructive" disabled={busy} onClick={() => act({ action: "review_mentor", userId: item.id, decision: "rejected", customerMessage: mentorDecisions[`${item.id}:message`] || "", internalNotes: mentorDecisions[`${item.id}:notes`] || "" }, "Mentor application rejected.")}><XCircle className="mr-2 h-4 w-4" />Reject</Button>
                        {publicDirectoryReady ? <Button asChild variant="outline"><Link href={`/mentorship/${item.id}`} target="_blank" rel="noreferrer"><Eye className="mr-2 h-4 w-4" />View public profile</Link></Button> : null}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 lg:grid-cols-[minmax(12rem,0.6fr)_1fr_1fr_auto]">
                    <select aria-label={`Decision for mentor ${item.id}`} className="rounded-md border bg-background px-3 py-2 text-sm" value={selectedDecision} onChange={(event) => setMentorDecisions((current) => ({ ...current, [item.id]: event.target.value }))}>
                      {mentorReviewOptions.map((option) => <option key={option} value={option}>{labelStatus(option)}</option>)}
                    </select>
                    <Input aria-label={`Message for mentor ${item.id}`} placeholder="Message shown to the applicant" value={mentorDecisions[`${item.id}:message`] || ""} onChange={(event) => setMentorDecisions((current) => ({ ...current, [`${item.id}:message`]: event.target.value }))} />
                    <Input aria-label={`Private notes for mentor ${item.id}`} placeholder="Private staff notes" value={mentorDecisions[`${item.id}:notes`] || ""} onChange={(event) => setMentorDecisions((current) => ({ ...current, [`${item.id}:notes`]: event.target.value }))} />
                    <Button variant="outline" disabled={busy} onClick={() => act({ action: "review_mentor", userId: item.id, decision: selectedDecision, customerMessage: mentorDecisions[`${item.id}:message`] || "", internalNotes: mentorDecisions[`${item.id}:notes`] || "" }, "Mentor review saved.")}>Save review</Button>
                  </div>

                  {deletableMentorStatuses.has(currentStatus) ? (
                    <div className="border-t pt-3"><Button variant="destructive" size="sm" disabled={busy} onClick={() => setDeleteTarget(item)}><Trash2 className="mr-2 h-4 w-4" />Delete submission</Button></div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
          {data.mentorApplications.length === 0 ? <Card><CardContent className="p-8 text-center text-muted-foreground">No mentor applications in the queue.</CardContent></Card> : null}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Requests and suggestions</h2>
        <div className="space-y-3">
          {data.requests.map((item) => {
            const selectedMentor = item.requestedMentorProfile;
            const canForward = Boolean(item.requestedMentorId) && ["submitted", "under_review", "ready_for_suggestions"].includes(item.status);
            return (
              <Card key={item.id}>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{item.title}</p><p className="text-sm text-muted-foreground">{item.menteeUserId} · {item.discipline} · {labelStatus(item.status)}</p></div><Badge>{labelStatus(item.currentLevel)}</Badge></div>
                  <p className="text-sm">Goal: {item.goal}</p>
                  {item.requestedMentorId ? (
                    <div className="rounded-md border border-primary/25 bg-primary/5 p-3 text-sm"><p className="font-medium">Requested mentor: {selectedMentor?.displayName || item.requestedMentorId}</p><p className="mt-1 text-muted-foreground">{selectedMentor?.professionalHeadline || "Official GO mentor"}{Number.isFinite(selectedMentor?.availableSlots) ? ` · ${selectedMentor.availableSlots} available slot${selectedMentor.availableSlots === 1 ? "" : "s"}` : ""}</p></div>
                  ) : null}
                  <p className="text-xs text-muted-foreground">Private accessibility request: {item.accessibilityRequest || "none provided"}</p>

                  <div className="flex flex-wrap items-center gap-3 border-t pt-3">
                    <Button variant="outline" size="sm" onClick={() => setRequestTarget(item)}><FileText className="mr-2 h-4 w-4" />Open full request</Button>
                    <p className="text-xs text-muted-foreground">Submitted {formatDateTime(item.submittedAt || item.createdAt)}</p>
                  </div>

                  <div className="grid gap-3 lg:grid-cols-[minmax(12rem,0.6fr)_1fr_auto]">
                    <select aria-label={`Request decision for ${item.id}`} className="rounded-md border bg-background px-3 py-2 text-sm" value={requestDecisions[item.id] || item.status} onChange={(event) => setRequestDecisions((current) => ({ ...current, [item.id]: event.target.value }))}>
                      {requestReviewOptions.map((option) => <option key={option} value={option}>{labelStatus(option)}</option>)}
                    </select>
                    <Input aria-label={`Customer message for ${item.id}`} placeholder="Message shown to the member" value={requestDecisions[`${item.id}:message`] || ""} onChange={(event) => setRequestDecisions((current) => ({ ...current, [`${item.id}:message`]: event.target.value }))} />
                    <Button disabled={busy} onClick={() => act({ action: "review_request", requestId: item.id, decision: requestDecisions[item.id] || "under_review", customerMessage: requestDecisions[`${item.id}:message`] || "" }, "Request review saved.")}>Save request review</Button>
                  </div>

                  {canForward ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/25 bg-primary/5 p-4"><div><p className="text-sm font-medium">Direct mentor request</p><p className="text-xs text-muted-foreground">GO checks approval and live capacity again before sending it to the mentor.</p></div><Button disabled={busy} onClick={() => act({ action: "forward_to_requested_mentor", requestId: item.id, customerMessage: requestDecisions[`${item.id}:message`] || "" }, "Request approved and sent to the selected mentor.")}>Approve and send to mentor</Button></div>
                  ) : null}

                  {["ready_for_suggestions", "suggestions_sent", "application_submitted"].includes(item.status) ? (
                    <div className="space-y-2 rounded-md border border-primary/20 bg-primary/5 p-4">
                      <p className="text-sm font-medium">Send approved mentor suggestions</p>
                      <p className="text-xs text-muted-foreground">Use one line per mentor: mentor user ID | concise reason.</p>
                      <textarea aria-label={`Mentor suggestions for ${item.id}`} className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" value={suggestions[item.id] || ""} onChange={(event) => setSuggestions((current) => ({ ...current, [item.id]: event.target.value }))} />
                      <Button disabled={busy} onClick={() => act({ action: "send_suggestions", requestId: item.id, suggestions: String(suggestions[item.id] || "").split("\n").map((line) => { const [mentorId, ...reason] = line.split("|"); return { mentorId: mentorId?.trim(), reasonSummary: reason.join("|").trim() }; }).filter((suggestion) => suggestion.mentorId) }, "Mentor suggestions sent.")}>Send suggestions</Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
          {data.requests.length === 0 ? <Card><CardContent className="p-8 text-center text-muted-foreground">No mentorship requests yet.</CardContent></Card> : null}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Engagements requiring attention</h2>
        <div className="space-y-3">
          {(data.engagements || []).filter((item) => ["paused", "completion_pending", "under_review"].includes(item.status)).map((item) => (
            <Card key={item.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{item.mentorDisplayName} · {labelStatus(item.status)}</p><p className="text-sm text-muted-foreground">{item.id} · {item.menteeDisplayName}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => act({ action: "engagement_action", engagementId: item.id, engagementAction: item.status === "paused" ? "resume" : "pause" }, "Engagement status updated.")}>{item.status === "paused" ? "Resume" : "Pause"}</Button><Button variant="destructive" disabled={busy} onClick={() => act({ action: "engagement_action", engagementId: item.id, engagementAction: "end_early", reasonCategory: "ended_by_go" }, "Engagement ended and capacity released.")}>End engagement</Button></div></CardContent></Card>
          ))}
          {!(data.engagements || []).some((item) => ["paused", "completion_pending", "under_review"].includes(item.status)) ? <Card><CardContent className="p-8 text-center text-muted-foreground">No engagements require staff attention.</CardContent></Card> : null}
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Private reports and staff alerts</CardTitle></CardHeader><CardContent className="space-y-3">{[...(data.reports || []), ...(data.alerts || [])].map((item) => <div key={item.id} className="rounded-md border p-3 text-sm"><div className="flex justify-between gap-3"><strong>{item.category || item.type}</strong><Badge variant="outline">{item.status}</Badge></div>{item.details ? <p className="mt-2 whitespace-pre-wrap">{item.details}</p> : null}<p className="mt-2 text-xs text-muted-foreground">Engagement {item.engagementId || "not specified"}</p>{item.category && item.status !== "resolved" ? <Button className="mt-3" size="sm" variant="outline" disabled={busy} onClick={() => act({ action: "resolve_report", reportId: item.id, status: "resolved" }, "Report resolved.")}>Mark resolved</Button> : null}</div>)}{!data.reports?.length && !data.alerts?.length ? <p className="text-sm text-muted-foreground">No reports or staff alerts.</p> : null}</CardContent></Card>
        <Card><CardHeader><CardTitle>Audit history</CardTitle></CardHeader><CardContent className="max-h-96 space-y-2 overflow-auto">{data.audit?.map((item) => <div key={item.id} className="rounded-md bg-muted/40 p-3 text-xs"><p className="font-medium">{item.action}</p><p className="text-muted-foreground">{item.entityType} {item.entityId} · {item.createdAt ? new Date(item.createdAt).toLocaleString() : "time unavailable"}</p></div>)}{!data.audit?.length ? <p className="text-sm text-muted-foreground">No mentorship audit events yet.</p> : null}</CardContent></Card>
      </section>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open && !busy) { setDeleteTarget(null); setDeleteReason(""); } }}>
        <DialogContent role="alertdialog">
          <DialogHeader><DialogTitle>Delete mentor submission?</DialogTitle><DialogDescription>This removes the mentor application and draft profile for {deleteTarget?.profile?.displayName || deleteTarget?.application?.displayName || deleteTarget?.id}. Current status: {labelStatus(deleteTarget?.application?.status || deleteTarget?.profile?.status)}.</DialogDescription></DialogHeader>
          <label className="space-y-2 text-sm"><span className="font-medium">Reason for deletion *</span><textarea autoFocus className="min-h-24 w-full rounded-md border bg-background px-3 py-2" value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} placeholder="Required for the private audit record" /></label>
          <DialogFooter><Button variant="outline" disabled={busy} onClick={() => { setDeleteTarget(null); setDeleteReason(""); }}>Cancel</Button><Button variant="destructive" disabled={busy || !deleteReason.trim()} onClick={confirmDelete}>{busy ? "Deleting…" : "Delete submission"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(requestTarget)} onOpenChange={(open) => { if (!open) setRequestTarget(null); }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Full mentorship request</DialogTitle>
            <DialogDescription>
              Review the complete submission from {requestTarget?.menteeDisplayName || requestTarget?.menteeUserId || "this member"}.
            </DialogDescription>
          </DialogHeader>
          {requestTarget ? (
            <div className="space-y-6">
              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Request details</h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <ApplicationDetailField label="Applicant" value={requestTarget.menteeDisplayName || requestTarget.menteeUserId} />
                  <ApplicationDetailField label="Applicant user ID" value={requestTarget.menteeUserId} />
                  <ApplicationDetailField label="Request title" value={requestTarget.title} />
                  <ApplicationDetailField label="Discipline" value={requestTarget.discipline} />
                  <ApplicationDetailField label="Current level" value={requestTarget.currentLevel} />
                  <ApplicationDetailField label="Preferred timeframe" value={requestTarget.preferredTimeframe} />
                  <ApplicationDetailField label="Languages" value={requestTarget.languagePreferences} />
                  <ApplicationDetailField label="Time zone" value={requestTarget.timeZone} />
                  <ApplicationDetailField label="Preferred format" value={requestTarget.preferredFormat} />
                  <ApplicationDetailField label="Availability" value={requestTarget.availability} />
                </dl>
                <div className="mt-3 grid gap-3">
                  <ApplicationDetailField label="Goal" value={requestTarget.goal} multiline />
                  <ApplicationDetailField label="Desired outcome" value={requestTarget.desiredOutcome} multiline />
                  <ApplicationDetailField label="Timeframe details" value={requestTarget.timeframeDetails} multiline />
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Project and mentor context</h3>
                {Array.isArray(requestTarget.projectLinks) && requestTarget.projectLinks.length ? (
                  <div className="mb-3 rounded-md border bg-muted/20 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Project links</p>
                    <ul className="mt-2 space-y-1 text-sm">
                      {requestTarget.projectLinks.map((link, index) => {
                        const label = typeof link === "string" ? `Project ${index + 1}` : link?.label || `Project ${index + 1}`;
                        const url = typeof link === "string" ? link : link?.url;
                        return <li key={`${url || label}-${index}`}>{url ? <a className="break-all text-primary underline" href={url} target="_blank" rel="noreferrer">{label}: {url}</a> : <span>{label}</span>}</li>;
                      })}
                    </ul>
                  </div>
                ) : <p className="mb-3 rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">No project links provided.</p>}
                <dl className="grid gap-3 sm:grid-cols-2">
                  <ApplicationDetailField label="Requested mentor" value={requestTarget.requestedMentorProfile?.displayName || requestTarget.requestedMentorId || "No specific mentor"} />
                  <ApplicationDetailField label="Mentor headline" value={requestTarget.requestedMentorProfile?.professionalHeadline} />
                </dl>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Privacy and member notes</h3>
                <dl className="grid gap-3">
                  <ApplicationDetailField label="Message to GO" value={requestTarget.customerMessage} multiline />
                  <ApplicationDetailField label="Accessibility request" value={requestTarget.accessibilityRequest} multiline />
                </dl>
                <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                  <ApplicationDetailField label="Data sharing consent" value={requestTarget.dataSharingConsent ? "Confirmed" : "Not confirmed"} />
                  <ApplicationDetailField label="Expectations acknowledged" value={requestTarget.expectationsAcknowledged ? "Confirmed" : "Not confirmed"} />
                  <ApplicationDetailField label="Consent version" value={requestTarget.consentVersion} />
                </dl>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">Review metadata</h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <ApplicationDetailField label="Request status" value={labelStatus(requestTarget.status)} />
                  <ApplicationDetailField label="Reviewed by" value={requestTarget.reviewedBy} />
                  <ApplicationDetailField label="Submitted" value={formatDateTime(requestTarget.submittedAt || requestTarget.createdAt)} />
                  <ApplicationDetailField label="Last updated" value={formatDateTime(requestTarget.updatedAt)} />
                  <ApplicationDetailField label="Review due" value={formatDateTime(requestTarget.reviewDueAt)} />
                  <ApplicationDetailField label="Closed" value={formatDateTime(requestTarget.closedAt)} />
                  <ApplicationDetailField label="Private staff notes" value={requestTarget.internalReviewNotes} multiline />
                </dl>
              </section>
            </div>
          ) : <p className="text-sm text-muted-foreground">No request details were submitted.</p>}
          <DialogFooter><Button variant="outline" onClick={() => setRequestTarget(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
