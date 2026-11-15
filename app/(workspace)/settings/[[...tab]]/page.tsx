"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/bits";
import { KeysPanel } from "@/components/settings/keys-panel";
import { ModelCatalog } from "@/components/settings/model-catalog";
import { SkillsSettings } from "@/components/skills/settings-panel";
import { PermissionRows } from "@/components/settings/permissions";
import { PermissionsMatrix } from "@/components/agents/permissions-matrix";
import { ConnectorsSettings } from "@/components/settings/connectors";
import { DesktopSettings } from "@/components/settings/desktop-panel";

const TABS = ["profile", "keys", "models", "usage", "appearance", "skills", "permissions", "connectors", "desktop"] as const;

export default function SettingsPage() {
  const params = useParams<{ tab?: string[] }>();
  const tab = (params.tab?.[0] as (typeof TABS)[number]) || "profile";
  const [message, setMessage] = useState("");

  return (
    <div className="mx-auto grid max-w-4xl gap-6 px-4 py-8 md:grid-cols-[180px_1fr]">
      <nav className="flex gap-1 overflow-x-auto pb-1 text-sm md:flex-col md:overflow-visible md:pb-0">{TABS.map((item) => <a key={item} href={`/settings/${item}`} className={`shrink-0 rounded-full px-3 py-2 capitalize ${tab === item ? "bg-surface text-ink shadow-sm" : "text-muted"}`}>{item}</a>)}</nav>
      <div>
        {tab === "profile" && <h1 className="text-2xl font-medium">Profile</h1>}
        {tab === "keys" && <KeysPanel />}
        {tab === "models" && <ModelCatalog />}
        {tab === "usage" && <Usage />}
        {tab === "appearance" && <Appearance />}
        {tab === "permissions" && <PermissionsMatrix />}
        {tab === "skills" && <SkillsSettings />}
        {tab === "permissions" && <PermissionRows />}
        {tab === "connectors" && <ConnectorsSettings />}
        {tab === "desktop" && <DesktopSettings />}
        {message ? <p className="mt-3 text-sm" role="status">{message}</p> : null}
      </div>
    </div>
  );
}

function Appearance() {
  const [theme, setTheme] = useState("light");
  useEffect(() => { setTheme(localStorage.getItem("kibotai-theme") || localStorage.getItem("vela-theme") || "light"); }, []);
  return (
    <div>
      <h1 className="text-2xl font-medium">Appearance</h1>
      <div className="mt-3">
        <Segmented label="Theme" value={theme} options={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "system", label: "System" }]} onChange={(next) => { setTheme(next); localStorage.setItem("kibotai-theme", next); const dark = next === "dark" || (next === "system" && matchMedia("(prefers-color-scheme: dark)").matches); document.documentElement.classList.toggle("dark", dark); }} />
      </div>
    </div>
  );
}

function Usage() {
  const [used, setUsed] = useState(0);
  const [allowance, setAllowance] = useState(0);
  useEffect(() => { void fetch("/api/profile").then((r) => r.json()).then((body) => { setUsed(body.user?.usedTokens ?? 0); setAllowance(body.user?.allowance ?? 0); }); }, []);
  return <div><h1 className="text-2xl font-medium">Usage</h1><p className="mt-2 text-sm text-muted">{used.toLocaleString()} of {allowance.toLocaleString()} workspace tokens. This is local accounting, not a provider invoice.</p></div>;
}
