/** 시안 화면 자리. 시안(해커톤시안.html)대로 채운다. */
export function SettingsPage({ handoverId }: { handoverId: string }) {
  return <div className="page" data-handover-id={handoverId}><h1>준비 중이에요</h1></div>;
}
