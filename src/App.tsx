import React, { useEffect, useMemo, useState } from "react";
import { hasSupabaseConfig, supabase } from "./lib/supabase";
import ProfileDashboard, {
  type Listing,
  type PaymentRow,
  type Profile,
} from "./ProfileDashboard";
import AdminDashboard from "./AdminDashboard";

type View = "market" | "auth" | "profile" | "admin";

const BOOST_RANK: Record<Listing["boost_tier"], number> = {
  VIP: 4,
  Featured: 3,
  Spotlight: 2,
  None: 1,
};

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
    images: [
      "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80",
    ],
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
    images: [
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80",
    ],
    boost_tier: "Featured",
    approved: true,
    created_at: new Date().toISOString(),
  },
];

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

  const [status, setStatus] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    refreshData();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        loadProfile(data.session.user.id, data.session.user.email || "");
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session?.user) {
        loadProfile(session.user.id, session.user.email || "");
      } else {
        setProfile(null);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function refreshData() {
    if (!supabase) return;
    const { data: lData } = await supabase
      .from("listings")
      .select("*")
      .order("created_at", { ascending: false });
    if (lData && lData.length) setListings(lData as Listing[]);

    const { data: pData } = await supabase.from("profiles").select("*");
    if (pData) setAllProfiles(pData as Profile[]);

    const { data: payData } = await supabase
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false });
    if (payData) setPayments(payData as PaymentRow[]);
  }

  async function loadProfile(userId: string, userEmail: string) {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      setStatus({ type: "error", text: error.message });
    }

    if (data) {
      setProfile(data as Profile);
    } else {
      const fallback: Profile = {
        id: userId,
        email: userEmail,
        full_name: fullName.trim() || userEmail.split("@")[0] || "EstateHub User",
        role: authRole,
        whatsapp: whatsapp.replace(/\D/g, ""),
        agency_bio: "",
        avatar_url: "",
        facebook: "",
        instagram: "",
        website: "",
        is_verified: false,
        plan: "free",
      };
      await supabase.from("profiles").upsert(fallback);
      setProfile(fallback);
    }
    await refreshData();
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    if (!supabase) {
      setStatus({ type: "error", text: "Missing Supabase env vars." });
      return;
    }
    setBusy(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (authMode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        if (data.user) {
          await loadProfile(data.user.id, data.user.email || cleanEmail);
        }
        setStatus({ type: "ok", text: "Signed in." });
        setView("profile");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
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
          setStatus({ type: "ok", text: "Account created." });
          setView("profile");
        } else {
          setStatus({
            type: "ok",
            text: "Account created. Confirm your email or disable email confirmation in Supabase Auth, then sign in.",
          });
          setAuthMode("login");
          setView("auth");
        }
      }
      setPassword("");
    } catch (err: unknown) {
      setStatus({ type: "error", text: err instanceof Error ? err.message : "Auth error" });
    } finally {
      setBusy(false);
    }
  }

  const verifiedRevenue = useMemo(
    () =>
      payments
        .filter((p) => p.status === "verified")
        .reduce((sum, p) => sum + Number(p.amount_ngn || 0), 0),
    [payments]
  );

  const visibleListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings
      .filter((l) => {
        const canSee = l.approved || profile?.role === "admin" || l.owner_id === profile?.id;
        const matchType = typeFilter === "All" || l.type === typeFilter;
        const matchQ =
          !q || l.title.toLowerCase().includes(q) || l.location.toLowerCase().includes(q);
        return canSee && matchType && matchQ;
      })
      .sort((a, b) => BOOST_RANK[b.boost_tier] - BOOST_RANK[a.boost_tier]);
  }, [listings, profile, search, typeFilter]);

  return (
    <>
      <nav className="navbar">
        <div className="logo" onClick={() => setView("market")}>
          ESTATE<span>HUB</span>
        </div>
        <div className="nav-actions">
          <button className="btn btn-ghost" onClick={() => setView("market")}>
            Marketplace
          </button>
          {profile?.role === "admin" && (
            <button className="btn btn-primary" onClick={() => setView("admin")}>
              Admin & AI (₦{verifiedRevenue.toLocaleString()})
            </button>
          )}
          {profile ? (
            <>
              <button className="btn btn-primary" onClick={() => setView("profile")}>
                {profile.full_name || "Profile"}
              </button>
              <button
                className="btn btn-ghost"
                onClick={async () => {
                  await supabase?.auth.signOut();
                  setProfile(null);
                  setView("market");
                }}
              >
                Sign Out
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={() => setView("auth")}>
              Log In / Register
            </button>
          )}
        </div>
      </nav>

      <main className="container">
        {!hasSupabaseConfig && <div className="alert alert-error">Missing Supabase env vars.</div>}
        {status && (
          <div className={`alert ${status.type === "ok" ? "alert-ok" : "alert-error"}`}>
            {status.text}
          </div>
        )}

        {view === "market" && (
          <>
            <section className="hero">
              <h1>EstateHub Nigeria Marketplace</h1>
              <p>
                Public guest browsing, verified agent storefronts, VIP/Featured boosts, revenue
                verification, and AI co-admin moderation.
              </p>
            </section>
            <div className="search-bar">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search city, estate, title..."
              />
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
                  <div
                    className="card-img"
                    style={
                      item.images?.[0]
                        ? { backgroundImage: `url(${item.images[0]})` }
                        : undefined
                    }
                  >
                    <span className={`badge ${item.boost_tier === "VIP" ? "badge-vip" : ""}`}>
                      {item.boost_tier !== "None" ? `${item.boost_tier} · ` : ""}
                      {item.type}
                      {!item.approved ? " · PENDING" : ""}
                    </span>
                  </div>
                  <div className="card-body">
                    <h3 className="card-title">{item.title}</h3>
                    <div className="muted">{item.location}</div>
                    <div className="price">{item.price_label}</div>
                    <a
                      className="btn btn-primary"
                      href={`https://wa.me/${item.whatsapp}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp Agent
                    </a>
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
              <button
                className={`btn ${authMode === "login" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setAuthMode("login")}
              >
                Log In
              </button>
              <button
                className={`btn ${authMode === "signup" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setAuthMode("signup")}
              >
                Register
              </button>
            </div>
            <form className="form" onSubmit={handleAuth}>
              {authMode === "signup" && (
                <>
                  <label>
                    Role
                    <select
                      value={authRole}
                      onChange={(e) => setAuthRole(e.target.value as "seeker" | "agent")}
                    >
                      <option value="agent">Agent</option>
                      <option value="seeker">Seeker</option>
                    </select>
                  </label>
                  <label>
                    Name
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </label>
                  <label>
                    WhatsApp
                    <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                  </label>
                </>
              )}
              <label>
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button className="btn btn-primary" disabled={busy}>
                {busy ? "Working..." : "Submit"}
              </button>
            </form>
          </section>
        )}

        {view === "profile" && profile && (
          <ProfileDashboard
            profile={profile}
            setProfile={setProfile}
            listings={listings}
            payments={payments}
            refreshData={refreshData}
            setStatus={setStatus}
          />
        )}

        {view === "profile" && !profile && (
          <section className="panel">
            <h2>Session not loaded yet</h2>
            <p className="muted">
              Confirm your email in Supabase Auth (or disable email confirmation for testing), then
              sign in again.
            </p>
            <button className="btn btn-primary" onClick={() => setView("auth")}>
              Back to Log In
            </button>
          </section>
        )}

        {view === "admin" && profile?.role === "admin" && (
          <AdminDashboard
            profile={profile}
            allProfiles={allProfiles}
            listings={listings}
            payments={payments}
            refreshData={refreshData}
            setStatus={setStatus}
          />
        )}
      </main>
    </>
  );
}
