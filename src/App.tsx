import React, { useEffect, useMemo, useState } from "react";
import { hasSupabaseConfig, supabase } from "./lib/supabase";

type Role = "seeker" | "agent" | "admin";
type View = "market" | "auth" | "profile" | "admin";

interface Profile {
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

interface Listing {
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

interface PaymentRow {
  id: string;
  user_id: string;
  listing_id: string | null;
  purpose: "boost_spotlight" | "boost_featured" | "boost_vip" | "verification" | "pro_plan";
  amount_ngn: number;
  reference: string;
  status: "pending" | "verified" | "rejected";
  created_at: string;
}

const DEMO_LISTINGS: Listing[] = [
  {
    id: "demo-1",
    owner_id: "demo-agent",
    title: "4-Bedroom Detached Duplex + BQ",
    type: "For Rent",
    location: "GRA Phase 2, Port Harcourt",
    price: 4500000,
    price_label: "₦4,500,000 / yr",
    whatsapp: "2348012345678",
    images: ["https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80"],
    boost_tier: "VIP",
    approved: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "demo-2",
    owner_id: "demo-agent",
    title: "3-Bedroom Smart Apartment",
    type: "For Sale",
    location: "Lekki Phase 1, Lagos",
    price: 125000000,
    price_label: "₦125,000,000",
    whatsapp: "2348098765432",
    images: ["https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80"],
    boost_tier: "Featured",
    approved: true,
    created_at: new Date().toISOString(),
  },
];

const PRICES = {
  boost_spotlight: 15000,
  boost_featured: 35000,
  boost_vip: 75000,
  verification: 25000,
  pro_plan: 50000,
} as const;

export default function App() {
  const [view, setView] = useState<View>("market");
  const [listings, setListings] = useState<Listing[]>(DEMO_LISTINGS);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");

  const [profile, setProfile] = useState<Profile | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authRole, setAuthRole] = useState<"seeker" | "agent">("agent");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  // Agent listing composer
  const [title, setTitle] = useState("");
  const [type, setType] = useState<Listing["type"]>("For Rent");
  const [location, setLocation] = useState("");
  const [priceLabel, setPriceLabel] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  // Payment / Boost recorder
  const [payPurpose, setPayPurpose] = useState<PaymentRow["purpose"]>("boost_featured");
  const [payRef, setPayRef] = useState("");
  const [payListingId, setPayListingId] = useState("");

  // AI Co-Admin prompt
  const [aiNote, setAiNote] = useState("");
  const [status, setStatus] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    refreshData();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) loadProfile(data.session.user.id, data.session.user.email || "");
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session?.user) loadProfile(session.user.id, session.user.email || "");
      else setProfile(null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function refreshData() {
    if (!supabase) return;
    const { data: lData } = await supabase.from("listings").select("*").order("created_at", { ascending: false });
    if (lData && lData.length) setListings(lData as Listing[]);
    const { data: pData } = await supabase.from("profiles").select("*");
    if (pData) setAllProfiles(pData as Profile[]);
    const { data: payData } = await supabase.from("payments").select("*").order("created_at", { ascending: false });
    if (payData) setPayments(payData as PaymentRow[]);
  }

  async function loadProfile(userId: string, userEmail: string) {
    if (!supabase) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
    if (data) setProfile(data as Profile);
    refreshData();
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    if (!supabase) return setStatus({ type: "error", text: "Missing Supabase env vars." });
    setBusy(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (authMode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
        setView("profile");
      } else {
        const { data, error } = await supabase.auth.signUp({ email: cleanEmail, password });
        if (error) throw error;
        if (data.user && data.session) {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            email: cleanEmail,
            full_name: fullName.trim() || cleanEmail.split("@")[0],
            role: authRole,
            whatsapp: whatsapp.replace(/\D/g, ""),
          });
          await loadProfile(data.user.id, cleanEmail);
          setView("profile");
        } else {
          setStatus({ type: "ok", text: "Check email to confirm, then log in." });
          setAuthMode("login");
        }
      }
      setPassword("");
    } catch (err: unknown) {
      setStatus({ type: "error", text: err instanceof Error ? err.message : "Auth error" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !profile) return;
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
    setStatus(error ? { type: "error", text: error.message } : { type: "ok", text: "Profile saved." });
    refreshData();
  }

  async function handleCreateListing(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !profile) return;
    setBusy(true);
    const numericPrice = Number(priceLabel.replace(/[^\d.]/g, "")) || 0;
    const { error } = await supabase.from("listings").insert({
      owner_id: profile.id,
      title: title.trim(),
      type,
      location: location.trim(),
      price: numericPrice,
      price_label: priceLabel.trim(),
      whatsapp: profile.whatsapp || whatsapp.replace(/\D/g, ""),
      images: imageUrl.trim() ? [imageUrl.trim()] : [],
      approved: profile.role === "admin",
    });
    setBusy(false);
    if (error) return setStatus({ type: "error", text: error.message });
    setTitle("");
    setLocation("");
    setPriceLabel("");
    setImageUrl("");
    setStatus({ type: "ok", text: profile.role === "admin" ? "Published." : "Submitted for admin approval." });
    refreshData();
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !profile || !payRef.trim()) return;
    setBusy(true);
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
    setStatus({ type: "ok", text: "Payment reference submitted for admin verification." });
    refreshData();
  }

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
    refreshData();
  }

  async function toggleApproveListing(l: Listing) {
    if (!supabase) return;
    await supabase.from("listings").update({ approved: !l.approved }).eq("id", l.id);
    refreshData();
  }

  const verifiedRevenue = useMemo(
    () => payments.filter((p) => p.status === "verified").reduce((sum, p) => sum + Number(p.amount_ngn || 0), 0),
    [payments]
  );

  const aiReport = useMemo(() => {
    const pendingListings = listings.filter((l) => !l.approved);
    const pendingPayments = payments.filter((p) => p.status === "pending");
    const missingWa = listings.filter((l) => !l.whatsapp || l.whatsapp.length < 10);
    const lines = [
      `Queue: ${pendingListings.length} pending listings, ${pendingPayments.length} pending payments.`,
      `Revenue: ₦${verifiedRevenue.toLocaleString()} verified across ${payments.filter((p) => p.status === "verified").length} transactions.`,
      missingWa.length ? `Risk flag: ${missingWa.length} listing(s) missing valid WhatsApp numbers.` : "Risk flag: all listings have WhatsApp contacts.",
    ];
    if (aiNote.trim()) lines.push(`Draft check ("${aiNote.trim()}"): include estate name, title/C of O status, and inspection fee rules.`);
    return lines;
  }, [listings, payments, verifiedRevenue, aiNote]);

  const visibleListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((l) => {
      const canSee = l.approved || profile?.role === "admin" || l.owner_id === profile?.id;
      const matchType = typeFilter === "All" || l.type === typeFilter;
      const matchQ = !q || l.title.toLowerCase().includes(q) || l.location.toLowerCase().includes(q);
      return canSee && matchType && matchQ;
    });
  }, [listings, profile, search, typeFilter]);

  return (
    <>
      <nav className="navbar">
        <div className="logo" onClick={() => setView("market")}>ESTATE<span>HUB</span></div>
        <div className="nav-actions">
          <button className="btn btn-ghost" onClick={() => setView("market")}>Marketplace</button>
          {profile?.role === "admin" && (
            <button className="btn btn-primary" onClick={() => setView("admin")}>
              Admin & AI (₦{verifiedRevenue.toLocaleString()})
            </button>
          )}
          {profile ? (
            <>
              <button className="btn btn-primary" onClick={() => setView("profile")}>{profile.full_name || "Profile"}</button>
              <button className="btn btn-ghost" onClick={async () => { await supabase?.auth.signOut(); setProfile(null); setView("market"); }}>Sign Out</button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => setView("auth")}>Log In / Register</button>
          )}
        </div>
      </nav>

      <main className="container">
        {!hasSupabaseConfig && <div className="alert alert-error">Missing Supabase env vars.</div>}
        {status && <div className={`alert ${status.type === "ok" ? "alert-ok" : "alert-error"}`}>{status.text}</div>}

        {view === "market" && (
          <>
            <section className="hero">
              <h1>EstateHub Nigeria Marketplace</h1>
              <p>Public guest browsing, verified agent storefronts, boosts, inspections, and admin moderation.</p>
            </section>
            <div className="search-bar">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search city, estate, title..." />
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="All">All Types</option>
                <option value="For Rent">For Rent</option>
                <option value="For Sale">For Sale</option>
                <option value="Shortlet">Shortlet</option>
                <option value="Land">Land</option>
                <option value="Commercial">Commercial</option>
              </select>
            </div>
            <div className="grid">
              {visibleListings.map((item) => (
                <article key={item.id} className="card">
                  <div className="card-img" style={item.images?.[0] ? { backgroundImage: `url(${item.images[0]})` } : undefined}>
                    <span className={`badge ${item.boost_tier === "VIP" ? "badge-vip" : ""}`}>
                      {item.boost_tier !== "None" ? `${item.boost_tier} · ` : ""}{item.type}{!item.approved ? " · PENDING" : ""}
                    </span>
                  </div>
                  <div className="card-body">
                    <h3 className="card-title">{item.title}</h3>
                    <div className="muted">{item.location}</div>
                    <div className="price">{item.price_label}</div>
                    <a className="btn btn-primary" href={`https://wa.me/${item.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp Agent</a>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {view === "auth" && (
          <section className="panel">
            <h2>{authMode === "login" ? "Log In" : "Register"}</h2>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <button className={`btn ${authMode === "login" ? "btn-primary" : "btn-ghost"}`} onClick={() => setAuthMode("login")}>Log In</button>
              <button className={`btn ${authMode === "signup" ? "btn-primary" : "btn-ghost"}`} onClick={() => setAuthMode("signup")}>Register</button>
            </div>
            <form className="form" onSubmit={handleAuth}>
              {authMode === "signup" && (
                <>
                  <label>Role<select value={authRole} onChange={(e) => setAuthRole(e.target.value as "seeker" | "agent")}><option value="agent">Agent</option><option value="seeker">Seeker</option></select></label>
                  <label>Name<input required value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>
                  <label>WhatsApp<input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} /></label>
                </>
              )}
              <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label>Password<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
              <button className="btn btn-primary" disabled={busy}>{busy ? "Working..." : "Submit"}</button>
            </form>
          </section>
        )}

        {view === "profile" && profile && (
          <div style={{ display: "grid", gap: 20 }}>
            <section className="panel">
              <h2>Profile & Storefront ({profile.role.toUpperCase()})</h2>
              <form className="form" onSubmit={handleSaveProfile}>
                <label>Name<input value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} /></label>
                <label>WhatsApp<input value={profile.whatsapp} onChange={(e) => setProfile({ ...profile, whatsapp: e.target.value })} /></label>
                <label>Bio<textarea rows={2} value={profile.agency_bio} onChange={(e) => setProfile({ ...profile, agency_bio: e.target.value })} /></label>
                <button className="btn btn-primary" disabled={busy}>Save Profile</button>
              </form>
            </section>

            <section className="panel">
              <h2>Post Property Listing</h2>
              <form className="form" onSubmit={handleCreateListing}>
                <label>Title<input required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
                <label>Type<select value={type} onChange={(e) => setType(e.target.value as Listing["type"])}><option>For Rent</option><option>For Sale</option><option>Shortlet</option><option>Land</option><option>Commercial</option></select></label>
                <label>Location<input required value={location} onChange={(e) => setLocation(e.target.value)} /></label>
                <label>Price Label<input required placeholder="₦3,500,000 / yr" value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} /></label>
                <label>Image URL<input placeholder="https://..." value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} /></label>
                <button className="btn btn-primary" disabled={busy}>Submit Listing</button>
              </form>
            </section>

            <section className="panel">
              <h2>Boosts, Verification & Pro Checkout</h2>
              <form className="form" onSubmit={handleSubmitPayment}>
                <label>Package
                  <select value={payPurpose} onChange={(e) => setPayPurpose(e.target.value as PaymentRow["purpose"])}>
                    <option value="boost_spotlight">Spotlight Boost — ₦15,000</option>
                    <option value="boost_featured">Featured Boost — ₦35,000</option>
                    <option value="boost_vip">VIP Boost — ₦75,000</option>
                    <option value="verification">Agent Verification — ₦25,000</option>
                    <option value="pro_plan">Pro Plan — ₦50,000</option>
                  </select>
                </label>
                <label>Listing ID (for boosts)
                  <select value={payListingId} onChange={(e) => setPayListingId(e.target.value)}>
                    <option value="">None</option>
                    {listings.filter((l) => l.owner_id === profile.id).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                  </select>
                </label>
                <label>Transfer Reference<input required placeholder="TRF-12345" value={payRef} onChange={(e) => setPayRef(e.target.value)} /></label>
                <button className="btn btn-primary" disabled={busy}>Log Payment for Verification</button>
              </form>
            </section>
          </div>
        )}

        {view === "admin" && profile?.role === "admin" && (
          <div style={{ display: "grid", gap: 20 }}>
            <section className="panel">
              <h2>Revenue Summary</h2>
              <p className="price">₦{verifiedRevenue.toLocaleString()} Verified</p>
              {payments.map((p) => (
                <div key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                  <span>{p.purpose} · ₦{Number(p.amount_ngn).toLocaleString()} · {p.reference} ({p.status})</span>
                  {p.status === "pending" && (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="btn btn-primary" onClick={() => verifyPayment(p, true)}>Verify</button>
                      <button className="btn btn-ghost" onClick={() => verifyPayment(p, false)}>Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </section>

            <section className="panel">
              <h2>AI Co-Admin</h2>
              <input value={aiNote} onChange={(e) => setAiNote(e.target.value)} placeholder="Paste listing draft notes to audit..." style={{ width: "100%", padding: 10, marginBottom: 10 }} />
              {aiReport.map((line, i) => <div key={i} className="muted" style={{ marginBottom: 6 }}>• {line}</div>)}
            </section>

            <section className="panel">
              <h2>Listing Moderation & Users</h2>
              {listings.map((l) => (
                <div key={l.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                  <span>{l.title} ({l.approved ? "Approved" : "Pending"})</span>
                  <button className="btn btn-ghost" onClick={() => toggleApproveListing(l)}>{l.approved ? "Unapprove" : "Approve"}</button>
                </div>
              ))}
              <div className="muted" style={{ marginTop: 12 }}>Registered accounts: {allProfiles.length}</div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
