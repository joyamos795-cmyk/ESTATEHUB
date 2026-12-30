import React, { useMemo, useState } from "react";
import { supabase } from "./lib/supabase";
import type { Listing, PaymentRow, Profile, Role } from "./ProfileDashboard";

interface Props {
  profile: Profile;
  allProfiles: Profile[];
  listings: Listing[];
  payments: PaymentRow[];
  refreshData: () => Promise<void>;
  setStatus: (s: { type: "ok" | "error"; text: string } | null) => void;
}

export default function AdminDashboard({
  profile,
  allProfiles,
  listings,
  payments,
  refreshData,
  setStatus,
}: Props) {
  const [tab, setTab] = useState<"revenue" | "listings" | "ai" | "users">("revenue");
  const [aiNote, setAiNote] = useState("");

  const verifiedRevenue = useMemo(
    () => payments.filter((p) => p.status === "verified").reduce((s, p) => s + Number(p.amount_ngn || 0), 0),
    [payments]
  );
  const pendingRevenue = useMemo(
    () => payments.filter((p) => p.status === "pending").reduce((s, p) => s + Number(p.amount_ngn || 0), 0),
    [payments]
  );
  const pendingListings = listings.filter((l) => !l.approved);

  const aiReport = useMemo(() => {
    const pendingPayments = payments.filter((p) => p.status === "pending");
    const missingWa = listings.filter((l) => !l.whatsapp || l.whatsapp.length < 10);
    const items = [
      `Moderation queue: ${pendingListings.length} listing(s) awaiting approval, ${pendingPayments.length} payment(s) awaiting verification (₦${pendingRevenue.toLocaleString()}).`,
      `Revenue health: ₦${verifiedRevenue.toLocaleString()} verified across ${payments.filter((p) => p.status === "verified").length} completed transaction(s).`,
      missingWa.length
        ? `Risk alert: ${missingWa.length} listing(s) missing valid WhatsApp numbers.`
        : "Risk check: every listing has a valid WhatsApp contact.",
    ];
    if (aiNote.trim()) {
      items.push(
        `Draft audit ("${aiNote.trim()}"): verify estate name, C of O / title status, service charge, and inspection fee transparency before approving.`
      );
    }
    return items;
  }, [listings, payments, pendingListings.length, pendingRevenue, verifiedRevenue, aiNote]);

  async function verifyPayment(pay: PaymentRow, approve: boolean) {
    if (!supabase) return;
    await supabase.from("payments").update({ status: approve ? "verified" : "rejected" }).eq("id", pay.id);
    if (approve) {
      if (pay.purpose === "verification") {
        await supabase.from("profiles").update({ is_verified: true }).eq("id", pay.user_id);
      } else if (pay.purpose === "pro_plan") {
        await supabase.from("profiles").update({ plan: "pro" }).eq("id", pay.user_id);
      } else if (pay.listing_id) {
        const tier = pay.purpose === "boost_vip" ? "VIP" : pay.purpose === "boost_featured" ? "Featured" : "Spotlight";
        await supabase.from("listings").update({ boost_tier: tier, approved: true }).eq("id", pay.listing_id);
      }
    }
    setStatus({ type: "ok", text: approve ? "Payment verified & benefits activated." : "Payment rejected." });
    refreshData();
  }

  async function toggleApproveListing(l: Listing) {
    if (!supabase) return;
    await supabase.from("listings").update({ approved: !l.approved }).eq("id", l.id);
    setStatus({ type: "ok", text: `${l.title} marked ${!l.approved ? "Approved" : "Pending"}.` });
    refreshData();
  }

  async function updateUserRole(target: Profile, role: Role) {
    if (!supabase) return;
    const { error } = await supabase.from("profiles").update({ role }).eq("id", target.id);
    if (error) return setStatus({ type: "error", text: error.message });
    setStatus({ type: "ok", text: `${target.full_name || target.email} updated to ${role}.` });
    refreshData();
  }

  return (
    <div className="dash-wrap">
      <div className="dash-hero">
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0 }}>EstateHub Admin & AI Co-Admin</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Signed in as {profile.full_name || profile.email}
          </p>
        </div>
        <span className="pill pill-vip">ADMIN CONTROL</span>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card"><span>Verified Revenue</span><strong>₦{verifiedRevenue.toLocaleString()}</strong></div>
        <div className="kpi-card"><span>Pending Revenue</span><strong>₦{pendingRevenue.toLocaleString()}</strong></div>
        <div className="kpi-card"><span>Pending Listings</span><strong>{pendingListings.length}</strong></div>
        <div className="kpi-card"><span>Total Accounts</span><strong>{allProfiles.length}</strong></div>
      </div>

      <div className="subtabs">
        <button className={`btn ${tab === "revenue" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("revenue")}>Revenue & Payments</button>
        <button className={`btn ${tab === "listings" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("listings")}>Listing Moderation ({listings.length})</button>
        <button className={`btn ${tab === "ai" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("ai")}>AI Co-Admin</button>
        <button className={`btn ${tab === "users" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("users")}>Users & Roles ({allProfiles.length})</button>
      </div>

      {tab === "revenue" && (
        <section className="dash-card">
          <h3>Payments Ledger</h3>
          {payments.length === 0 ? (
            <p className="muted">No payments logged yet.</p>
          ) : (
            <div className="table-list">
              {payments.map((p) => (
                <div key={p.id} className="table-row">
                  <div>
                    <strong>{p.purpose.replace("_", " ").toUpperCase()} — ₦{Number(p.amount_ngn).toLocaleString()}</strong>
                    <div className="muted">Ref: {p.reference} · Status: {p.status}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {p.status === "pending" ? (
                      <>
                        <button className="btn btn-primary" onClick={() => verifyPayment(p, true)}>Verify</button>
                        <button className="btn btn-ghost" onClick={() => verifyPayment(p, false)}>Reject</button>
                      </>
                    ) : (
                      <span className={`pill ${p.status === "verified" ? "pill-ok" : ""}`}>{p.status}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "listings" && (
        <section className="dash-card">
          <h3>Listing Approval Queue</h3>
          <div className="table-list">
            {listings.map((l) => (
              <div key={l.id} className="table-row">
                <div>
                  <strong>{l.title}</strong>
                  <div className="muted">{l.location} · {l.price_label} · Boost: {l.boost_tier}</div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className={`pill ${l.approved ? "pill-ok" : ""}`}>{l.approved ? "Approved" : "Pending"}</span>
                  <button className="btn btn-ghost" onClick={() => toggleApproveListing(l)}>
                    {l.approved ? "Unapprove" : "Approve"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "ai" && (
        <section className="dash-card">
          <h3>AI Co-Admin Briefing</h3>
          <input
            className="full-input"
            value={aiNote}
            onChange={(e) => setAiNote(e.target.value)}
            placeholder="Paste a listing draft or note to audit..."
          />
          <div className="table-list" style={{ marginTop: 12 }}>
            {aiReport.map((line, i) => (
              <div key={i} className="table-row">
                <span>{line}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "users" && (
        <section className="dash-card">
          <h3>Registered Accounts</h3>
          <div className="table-list">
            {allProfiles.map((u) => (
              <div key={u.id} className="table-row">
                <div>
                  <strong>{u.full_name || u.email}</strong>
                  <div className="muted">{u.email} · {u.is_verified ? "Verified" : "Unverified"} · {u.plan.toUpperCase()}</div>
                </div>
                <select value={u.role} onChange={(e) => updateUserRole(u, e.target.value as Role)}>
                  <option value="seeker">seeker</option>
                  <option value="agent">agent</option>
                  <option value="admin">admin</option>
                </select>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
