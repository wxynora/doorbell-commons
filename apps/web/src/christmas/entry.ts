export const CHRISTMAS_PATH = "/christmas.html";
export const CHRISTMAS_ENTRY = `<button class="candidate2-christmas-entry" type="button" hidden
  title="铃野圣诞集市 · 每一盏灯都有来处" aria-label="进入铃野圣诞集市" onclick="openLingyeRoute('${CHRISTMAS_PATH}', '铃野圣诞集市')">
  <svg viewBox="0 0 64 64" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#8fb0ac" d="M9 54h46v4H9z"/><path fill="#fff8dd" d="M6 52h52v4H6z"/>
    <path fill="#773b30" d="M26 45h12v14H26z"/><path fill="#c88342" d="M29 49h5v8h-5z"/>
    <path fill="#12463f" d="M29 10h6v4h4v4h4v5h4v5h-4v3h5v4h4v6h-5v2h5v4h5v6H7v-6h5v-4h5v-2h-5v-6h4v-4h5v-3h-4v-5h4v-5h4v-4h4z"/>
    <path fill="#247956" d="M29 13h6v4h4v4h4v4H21v-4h4v-4h4zM24 26h16v4h4v5h5v3H15v-3h5v-5h4zM20 39h24v4h4v4h5v3H11v-3h5v-4h4z"/>
    <path fill="#4ea55f" d="M29 15h4v5h-4v4h-6v-3h3v-3h3zM24 29h8v3h-5v4h-7v-3h4zM20 41h9v3h-5v4H14v-2h6z"/>
    <path fill="#c4e4de" d="M17 24h9v-2h7v-2h5v3h6v4h-9v-2h-6v3H17zM14 36h8v-2h6v3h11v-2h9v4h-7v2H28v-2H14zM9 48h8v2h9v-2h6v4H9zm31 0h8v-2h4v3h3v3H40z"/>
    <path fill="#fffbea" d="M19 23h6v-2h7v3h-6v2h-7zm14-4h5v3h5v3h-6v-3h-4zM16 35h5v-2h5v3H16zm15 1h7v-2h6v3h-6v2h-7zM10 47h6v3h-6zm33 0h6v3h-6z"/>
    <path fill="#eaa12d" d="M30 1h4v5h6v4h-3v3h1v4h-4v-2h-4v2h-4v-4h1v-3h-3V6h6z"/>
    <path fill="#ffe375" d="M31 3h2v4h5v2h-3v5h-2v-2h-3v2h-2V9h-2V7h5zM20 29h5v5h-5zm20 11h5v5h-5zm-12 3h4v4h-4z"/>
    <path fill="#c43439" d="M31 26h7v7h-7zM20 39h7v7h-7zM39 20h5v5h-5zM33 46h6v6h-6z"/>
    <path fill="#ff7461" d="M32 26h4v4h-4zM20 39h4v4h-4zm14 7h3v3h-3z"/>
    <path fill="#fff7bc" d="M30 6h3v3h-3zm2 20h2v2h-2zm-12 13h2v2h-2zm20 1h2v2h-2zM11 17h2v3h3v2h-3v3h-2v-3H8v-2h3zm40-7h2v3h3v2h-3v3h-2v-3h-3v-2h3z"/>
  </svg>
</button>`;

export const CHRISTMAS_STYLES = `
.screen--lingye .candidate2-christmas-entry {
  top: calc(118px + 4 * var(--candidate2-lingye-rail-icon-size));
  filter: drop-shadow(0 3px 5px #40352650);
}
.candidate2-christmas-entry[hidden] { display:none; }
.candidate2-christmas-entry svg { display:block; width:100%; height:100%; pointer-events:none; }
.candidate2-christmas-entry:focus-visible { outline:3px solid #488c9a; outline-offset:3px; }
`;

export const CHRISTMAS_END = Date.parse("2026-12-26T00:00:00+08:00");

export async function christmasOpen(signal: AbortSignal) {
  const response = await fetch("/api/lingye/christmas", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({op:"notice",args:{}}), signal,
  });
  return response.ok && (await response.json()).data?.active === true;
}
