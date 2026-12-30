import React, { useEffect, useMemo, useState } from "react";
import { hasSupabaseConfig, supabase } from "./lib/supabase";

type Role = "seeker" | "agent" | "admin";
type View = "market" | "auth" | "profile";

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
  price_label: string;
  whatsapp: string;
  images: string[];
  boost_tier: "None" | "Spotlight" | "Featured" | "VIP";
  approved: boolean;
  created_at: string;
}

const DEMO_LISTINGS: Listing[] = [
  {
    id: "demo-1",
    owner_id: "demo-agent",
    title: "4-Bedroom Detached Duplex + BQ",
    type: "For Rent",
    location: "GRA Phase 2, Port Harcourt",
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
    price_label: "₦125,000,000",
    whatsapp: "2348098765432",
    images: [
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80",
    ],
    boost_tier: "Featured",
    approved: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "demo-3",
    owner_id: "demo-agent",
    title: "Executive Furnished Shortlet",
    type: "Shortlet",
    location: "Maitama, Abuja",
    price_label: "₦140,000 / night",
    whatsapp: "2348055511122",
    images: [
      "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1000&q=80",
    ],
    boost_tier: "Spotlight",
    approved: true,
    created_at: new Date().toISOString(),
  },
];

export default function App() {
  const [view, setView] = useState<View>("market");
  const [listings, setListings] = useState<Listing[]>(DEMO_LISTINGS);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");

  const [profile, setProfile] = useState<Profile | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authRole, setAuthRole] = useState<"seeker" | "agent">("seeker");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  const [status, setStatus] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;

    supabase
      .from("listings")
      .select("*")
      .eq("approved", true)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (data && data.length > 0) setListings(data as Listing[]);
      });

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) loadProfile(data.session.user.id, data.session.user.email || "");
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadProfile(session.user.id, session.user.email || "");
      } else {
        setProfile(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadProfile(userId: string, userEmail: string) {
    if (!supabase) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
    if (data) {
      setProfile(data as Profile);
    } else {
      setProfile({
        id: userId,
        email: userEmail,
        full_name: userEmail.split("@")[0],
        role: "seeker",
        whatsapp: "",
        agency_bio: "",
        avatar_url: "",
        facebook: "",
        instagram: "",
        website: "",
        is_verified: false,
        plan: "free",
      });
    }
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    if (!supabase) {
      setStatus({
        type: "error",
        text: "Supabase keys are missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in Cloudflare.",
      });
      return;
    }

    setBusy(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (authMode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        setPassword("");
        setStatus({ type: "ok", text: "Signed in successfully." });
        setView("profile");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: fullName.trim(), role: authRole, whatsapp: whatsapp.trim() },
          },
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
          setStatus({ type: "ok", text: "Account created! Welcome to EstateHub." });
          setView("profile");
        } else {
          setStatus({
            type: "ok",
            text: "Account created. Check your email to confirm, then log in.",
          });
          setAuthMode("login");
        }
        setPassword("");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Authentication failed.";
      setStatus({ type: "error", text: message });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !profile) return;
    setBusy(true);
    setStatus(null);
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role: profile.role,
        whatsapp: profile.whatsapp.replace(/\D/g, ""),
        agency_bio: profile.agency_bio,
        avatar_url: profile.avatar_url,
        facebook: profile.facebook,
        instagram: profile.instagram,
        website: profile.website,
      });
      if (error) throw error;
      setStatus({ type: "ok", text: "Profile saved." });
    } catch (err: unknown) {
      setStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Could not save profile.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (supabase) await supabase.auth.signOut();
    setProfile(null);
    setView("market");
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((l) => {
      const matchType = typeFilter === "All" || l.type === typeFilter;
      const matchQuery =
        !q ||
        l.title.toLowerCase().includes(q) ||
        l.location.toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [listings, search, typeFilter]);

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
          {profile ? (
            <>
              <button className="btn btn-primary" onClick={() => setView("profile")}>
                {profile.full_name || "My Profile"}
              </button>
              <button className="btn btn-ghost" onClick={handleSignOut}>
                Sign Out
              </button>
            </>
          ) : (
            <button
              className="btn btn-primary"
              onClick={() => {
                setAuthMode("login");
                setStatus(null);
                setView("auth");
              }}
            >
              Log In / Register
            </button>
          )}
        </div>
      </nav>

      <main className="container">
        {!hasSupabaseConfig && (
          <div className="alert alert-error">
            Supabase is not connected yet. Set <strong>VITE_SUPABASE_URL</strong> and{" "}
            <strong>VITE_SUPABASE_PUBLISHABLE_KEY</strong> in Cloudflare Pages to enable live auth
            and database sync.
          </div>
        )}

        {view === "market" && (
          <>
            <section className="hero">
              <h1>Find Verified Properties Across Nigeria</h1>
              <p>
                Browse approved homes, land, and shortlets directly as a guest. Sign up to save
                listings, book inspections, or build your verified agent storefront.
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  className="btn"
                  style={{ background: "var(--accent)", color: "#16241e" }}
                  onClick={() => {
                    setAuthRole("agent");
                    setAuthMode("signup");
                    setView("auth");
                  }}
                >
                  Become a Verified Agent
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ color: "#fff", borderColor: "rgba(255,255,255,0.4)" }}
                  onClick={() => {
                    setAuthRole("seeker");
                    setAuthMode("signup");
                    setView("auth");
                  }}
                >
                  Create Seeker Account
                </button>
              </div>
            </section>

            <div className="search-bar">
              <input
                type="text"
                placeholder="Search by city, estate, or property title..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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
              {filtered.map((item) => (
                <article key={item.id} className="card">
                  <div
                    className="card-img"
                    style={
                      item.images[0]
                        ? { backgroundImage: `url(${item.images[0]})` }
                        : undefined
                    }
                  >
                    <span
                      className={`badge ${item.boost_tier === "VIP" ? "badge-vip" : ""}`}
                    >
                      {item.boost_tier !== "None" ? `${item.boost_tier} · ` : ""}
                      {item.type}
                    </span>
                  </div>
                  <div className="card-body">
                    <h3 className="card-title">{item.title}</h3>
                    <div className="muted">{item.location}</div>
                    <div className="price">{item.price_label}</div>
                    <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
                      <a
                        className="btn btn-primary"
                        style={{ flex: 1 }}
                        href={`https://wa.me/${item.whatsapp}?text=${encodeURIComponent(
                          `Hello, I am interested in "${item.title}" (${item.price_label}) on EstateHub.`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        WhatsApp
                      </a>
                      <button
                        className="btn btn-ghost"
                        onClick={() => setView(profile ? "profile" : "auth")}
                      >
                        Book
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {view === "auth" && (
          <section className="panel">
            <h2 style={{ marginTop: 0 }}>
              {authMode === "login" ? "Log In to EstateHub" : "Create Your EstateHub Account"}
            </h2>
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              <button
                type="button"
                className={`btn ${authMode === "login" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => {
                  setAuthMode("login");
                  setStatus(null);
                }}
              >
                Log In
              </button>
              <button
                type="button"
                className={`btn ${authMode === "signup" ? "btn-primary" : "btn-ghost"}`}
                onClick={() => {
                  setAuthMode("signup");
                  setStatus(null);
                }}
              >
                Register
              </button>
            </div>

            {status && (
              <div className={`alert ${status.type === "ok" ? "alert-ok" : "alert-error"}`}>
                {status.text}
              </div>
            )}

            <form className="form" onSubmit={handleAuth}>
              {authMode === "signup" && (
                <>
                  <label>
                    Account Type
                    <select
                      value={authRole}
                      onChange={(e) => setAuthRole(e.target.value as "seeker" | "agent")}
                    >
                      <option value="seeker">House Seeker / Buyer</option>
                      <option value="agent">Agent / Realtor / Developer</option>
                    </select>
                  </label>
                  <label>
                    Full Name or Agency Name
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Prime Crest Homes"
                    />
                  </label>
                  <label>
                    WhatsApp Number
                    <input
                      type="text"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="2348012345678"
                    />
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
                  placeholder="you@example.com"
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
                  placeholder="Minimum 6 characters"
                />
              </label>
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? "Please wait..." : authMode === "login" ? "Log In" : "Create Account"}
              </button>
            </form>
          </section>
        )}

        {view === "profile" && profile && (
          <section className="panel">
            <div className="profile-header">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.full_name} className="avatar" />
              ) : (
                <div className="avatar">
                  {(profile.full_name || profile.email).charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <h2 style={{ margin: "0 0 4px" }}>{profile.full_name}</h2>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span className="pill">{profile.role.toUpperCase()}</span>
                  <span className="pill pill-gold">
                    {profile.is_verified ? "Verified Agent" : "Unverified"}
                  </span>
                  <span className="pill">{profile.plan.toUpperCase()} Plan</span>
                </div>
              </div>
            </div>

            {status && (
              <div className={`alert ${status.type === "ok" ? "alert-ok" : "alert-error"}`}>
                {status.text}
              </div>
            )}

            <form className="form" onSubmit={handleSaveProfile}>
              <label>
                Full Name / Agency Name
                <input
                  type="text"
                  value={profile.full_name}
                  onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                />
              </label>
              <label>
                WhatsApp Number
                <input
                  type="text"
                  value={profile.whatsapp}
                  onChange={(e) => setProfile({ ...profile, whatsapp: e.target.value })}
                  placeholder="2348012345678"
                />
              </label>
              <label>
                Bio / Areas Covered
                <textarea
                  rows={3}
                  value={profile.agency_bio}
                  onChange={(e) => setProfile({ ...profile, agency_bio: e.target.value })}
                  placeholder="Tell buyers and renters about your properties and coverage areas."
                />
              </label>
              <label>
                Avatar / Logo URL
                <input
                  type="url"
                  value={profile.avatar_url}
                  onChange={(e) => setProfile({ ...profile, avatar_url: e.target.value })}
                  placeholder="https://..."
                />
              </label>
              <label>
                Instagram
                <input
                  type="text"
                  value={profile.instagram}
                  onChange={(e) => setProfile({ ...profile, instagram: e.target.value })}
                  placeholder="https://instagram.com/..."
                />
              </label>
              <label>
                Website
                <input
                  type="text"
                  value={profile.website}
                  onChange={(e) => setProfile({ ...profile, website: e.target.value })}
                  placeholder="https://..."
                />
              </label>
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? "Saving..." : "Save Profile"}
              </button>
            </form>
          </section>
        )}
      </main>

      <footer className="footer">
        © {new Date().getFullYear()} EstateHub · Verified Real Estate Marketplace
      </footer>
    </>
  );
}
