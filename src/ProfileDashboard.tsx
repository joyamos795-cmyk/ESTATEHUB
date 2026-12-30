import React, { useState } from "react";
import { supabase } from "./lib/supabase";

export type Role = "seeker" | "agent" | "admin";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  whatsapp: string;
  agency_bio: string;
  avatar_url: string;
  facebook: string;
  instagram: string;
  website: string;
  is_verified: boolean;
  plan: "free" | "pro";
}

export interface Listing {
  id: string;
  owner_id: string;
  title: string;
  type: "For Rent" | "For Sale" | "Shortlet" | "Land" | "Commercial";
  location: string;
  price: number;
  price_label: string;
  whatsapp: string;
  images: string[];
  boost_tier: "None" | "Spotlight" | "Featured" | "VIP";
  approved: boolean;
  created_at: string;
}

export interface PaymentRow {
  id: string;
  user_id: string;
  listing_id: string | null;
  purpose: "boost_spotlight" | "boost_featured" | "boost_vip" | "verification" | "pro_plan";
  amount_ngn: number;
  reference: string;
  status: "pending" | "verified" | "rejected";
  created_at: string;
}

const PRICES = {
  boost_spotlight: 15000,
  boost_featured: 35000,
  boost_vip: 75000,
  verification: 25000,
  pro_plan: 50000,
} as const;

interface Props {
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile | null>>;
  listings: Listing[];
  payments: PaymentRow[];
  refreshData: () => Promise<void>;
  setStatus: (s: { type: "ok" | "error"; text: string } | null) => void;
}

export default function ProfileDashboard({
  profile,
  setProfile,
  listings,
  payments,
  refreshData,
  setStatus,
}: Props) {
  const [tab, setTab] = useState<"profile" | "post" | "listings" | "billing">("profile");
  const [busy, setBusy] = useState(false);

  // Listing composer
  const [title, setTitle] = useState("");
  const [type, setType] = useState<Listing["type"]>("For Rent");
  const [location, setLocation] = useState("");
  const [priceLabel, setPriceLabel] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  // Boost / billing
  const [payPurpose, setPayPurpose] = useState<PaymentRow["purpose"]>("boost_featured");
  const [payListingId, setPayListingId] = useState("");
  const [payRef, setPayRef] = useState("");

  const myListings = listings.filter((l) => l.owner_id === profile.id);
  const myPayments = payments.filter((p) => p.user_id === profile.id);
  const approvedCount = myListings.filter((l) => l.approved).length;
  const activeBoosts = myListings.filter((l) => l.boost_tier !== "None").length;
  const pendingPayCount = myPayments.filter((p) => p.status === "pending").length;

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setStatus(null);
    const { error } = await supabase.from("profiles").upsert({
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      role: profile.role,
      whatsapp: profile.whatsapp.replace(/\D/g, ""),
      agency_bio: profile.agency_bio,
      avatar_url: profile.avatar_url,
      instagram: profile.instagram,
      website: profile.website,
    });
    setBusy(false);
    setStatus(error ? { type: "error", text: error.message } : { type: "ok", text: "Profile updated." });
    refreshData();
  }

  async function handleCreateListing(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setStatus(null);
    const numericPrice = Number(priceLabel.replace(/[^\d.]/g, "")) || 0;
    const { error } = await supabase.from("listings").insert({
      owner_id: profile.id,
      title: title.trim(),
      type,
      location: location.trim(),
      price: numericPrice,
      price_label: priceLabel.trim(),
      whatsapp: profile.whatsapp.replace(/\D/g, ""),
      images: imageUrl.trim() ? [imageUrl.trim()] : [],
      approved: profile.role === "admin",
    });
    setBusy(false);
    if (error) return setStatus({ type: "error", text: error.message });
    setTitle("");
    setLocation("");
    setPriceLabel("");
    setImageUrl("");
    setStatus({
      type: "ok",
      text: profile.role === "admin" ? "Property published live." : "Property submitted for admin approval.",
    });
    setTab("listings");
    refreshData();
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !payRef.trim()) return;
    setBusy(true);
    setStatus(null);
    const { error } = await supabase.from("payments").insert({
      user_id: profile.id,
      listing_id: payListingId || null,
      purpose: payPurpose,
      amount_ngn: PRICES[payPurpose],
      reference: payRef.trim(),
      status: "pending",
    });
    setBusy(false);
    if (error) return setStatus({ type: "error", text: error.message });
    setPayRef("");
    setStatus({ type: "ok", text: "Payment logged. Admin will verify and activate shortly." });
    refreshData();
  }

  const initials = (profile.full_name || profile.email || "EH")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="dash-wrap">
      <div className="dash-hero">
        <div className="dash-avatar" style={profile.avatar_url ? { backgroundImage: `url(${profile.avatar_url})` } : undefined}>
          {!profile.avatar_url && initials}
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0 }}>{profile.full_name || "EstateHub Member"}</h2>
          <p className="muted" style={{ margin: "4px 0 8px" }}>
            {profile.email} {profile.whatsapp ? `· +${profile.whatsapp}` : ""}
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span className="pill">{profile.role.toUpperCase()}</span>
            <span className={`pill ${profile.is_verified ? "pill-ok" : ""}`}>
              {profile.is_verified ? "Verified Agent" : "Unverified"}
            </span>
            <span className={`pill ${profile.plan === "pro" ? "pill-vip" : ""}`}>
              {profile.plan.toUpperCase()} PLAN
            </span>
          </div>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card"><span>My Listings</span><strong>{myListings.length}</strong></div>
        <div className="kpi-card"><span>Approved Live</span><strong>{approvedCount}</strong></div>
        <div className="kpi-card"><span>Active Boosts</span><strong>{activeBoosts}</strong></div>
        <div className="kpi-card"><span>Pending Payments</span><strong>{pendingPayCount}</strong></div>
      </div>

      <div className="subtabs">
        <button className={`btn ${tab === "profile" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("profile")}>Edit Profile</button>
        <button className={`btn ${tab === "post" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("post")}>Post Property</button>
        <button className={`btn ${tab === "listings" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("listings")}>My Listings ({myListings.length})</button>
        <button className={`btn ${tab === "billing" ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab("billing")}>Boosts & Billing</button>
      </div>

      {tab === "profile" && (
        <section className="dash-card">
          <h3>Storefront & Contact Details</h3>
          <form className="form-grid" onSubmit={handleSaveProfile}>
            <label>Full / Agency Name<input value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} /></label>
            <label>WhatsApp (e.g. 2348012345678)<input value={profile.whatsapp} onChange={(e) => setProfile({ ...profile, whatsapp: e.target.value })} /></label>
            <label>Avatar Photo URL<input placeholder="https://..." value={profile.avatar_url} onChange={(e) => setProfile({ ...profile, avatar_url: e.target.value })} /></label>
            <label>Instagram Handle<input placeholder="@youragency" value={profile.instagram} onChange={(e) => setProfile({ ...profile, instagram: e.target.value })} /></label>
            <label className="span-2">Website<input placeholder="https://..." value={profile.website} onChange={(e) => setProfile({ ...profile, website: e.target.value })} /></label>
            <label className="span-2">Agency Bio<textarea rows={3} value={profile.agency_bio} onChange={(e) => setProfile({ ...profile, agency_bio: e.target.value })} /></label>
            <div className="span-2">
              <button className="btn btn-primary" disabled={busy}>{busy ? "Saving..." : "Save Profile Changes"}</button>
            </div>
          </form>
        </section>
      )}

      {tab === "post" && (
        <section className="dash-card">
          <h3>Publish New Property Listing</h3>
          <form className="form-grid" onSubmit={handleCreateListing}>
            <label className="span-2">Property Title<input required placeholder="e.g. 4-Bedroom Duplex with BQ" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label>Category
              <select value={type} onChange={(e) => setType(e.target.value as Listing["type"])}>
                <option>For Rent</option>
                <option>For Sale</option>
                <option>Shortlet</option>
                <option>Land</option>
                <option>Commercial</option>
              </select>
            </label>
            <label>Price Label<input required placeholder="₦3,500,000 / yr" value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} /></label>
            <label>Location / Estate<input required placeholder="GRA Phase 2, Port Harcourt" value={location} onChange={(e) => setLocation(e.target.value)} /></label>
            <label>Image URL<input placeholder="https://..." value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} /></label>
            <div className="span-2">
              <button className="btn btn-primary" disabled={busy}>{busy ? "Submitting..." : "Submit Listing"}</button>
            </div>
          </form>
        </section>
      )}

      {tab === "listings" && (
        <section className="dash-card">
          <h3>My Submitted Listings</h3>
          {myListings.length === 0 ? (
            <p className="muted">No listings yet. Click <strong>Post Property</strong> to add your first listing.</p>
          ) : (
            <div className="table-list">
              {myListings.map((l) => (
                <div key={l.id} className="table-row">
                  <div>
                    <strong>{l.title}</strong>
                    <div className="muted">{l.location} · {l.price_label}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span className="pill">{l.boost_tier}</span>
                    <span className={`pill ${l.approved ? "pill-ok" : ""}`}>{l.approved ? "Approved" : "Pending"}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "billing" && (
        <div className="two-col">
          <section className="dash-card">
            <h3>Boosts, Verification & Pro Plan</h3>
            <form className="form" onSubmit={handleSubmitPayment}>
              <label>Select Package
                <select value={payPurpose} onChange={(e) => setPayPurpose(e.target.value as PaymentRow["purpose"])}>
                  <option value="boost_spotlight">Spotlight Boost — ₦15,000</option>
                  <option value="boost_featured">Featured Boost — ₦35,000</option>
                  <option value="boost_vip">VIP Boost — ₦75,000</option>
                  <option value="verification">Agent Verification Badge — ₦25,000</option>
                  <option value="pro_plan">Pro Agent Plan — ₦50,000</option>
                </select>
              </label>
              <label>Apply to Listing (for boosts)
                <select value={payListingId} onChange={(e) => setPayListingId(e.target.value)}>
                  <option value="">None / Account upgrade</option>
                  {myListings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                </select>
              </label>
              <label>Bank Transfer / Paystack Reference
                <input required placeholder="TRF-123456" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
              </label>
              <button className="btn btn-primary" disabled={busy}>Submit Payment Reference</button>
            </form>
          </section>

          <section className="dash-card">
            <h3>My Payment History</h3>
            {myPayments.length === 0 ? (
              <p className="muted">No payment references submitted yet.</p>
            ) : (
              <div className="table-list">
                {myPayments.map((p) => (
                  <div key={p.id} className="table-row">
                    <div>
                      <strong>{p.purpose.replace("_", " ").toUpperCase()}</strong>
                      <div className="muted">₦{Number(p.amount_ngn).toLocaleString()} · {p.reference}</div>
                    </div>
                    <span className={`pill ${p.status === "verified" ? "pill-ok" : ""}`}>{p.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
