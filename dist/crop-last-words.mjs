const pools = {
    N: ["你再往左摸摸，那边有个贵的。", "我旁边那棵也熟了。没别的意思。", "等一下，我有一只鞋还在土里。", "妈说有人来接我，我还以为是ta。"],
    R: ["你挑了半天才挑中我，我刚才还有点高兴。", "能从正门走吗？我想让隔壁看看我也有人接。", "轻点，我在这片地里大小也算个人物。"],
    SR: ["你等我把叶子捋一下。通缉令上要用的。", "我练了三个月的开花，给你看一眼再走行吗？", "我妈逢人就说我有出息。你看这事怎么跟ta说。"],
    SSR: ["早知道长普通点了。", "你等会，我举报一下隔壁地里还有个SP。"],
    SP: ["这块地到底有没有一棵好菜？", "预言里说，今夜会有一双手将我托起。没提塑料袋。", "族谱从我开始写吧。也就写到我了。", "我等了三百年才等到命定之人。你先把脸上的丝袜摘了。"],
};
const icons = {carrot:"🥕", corn:"🌽", onion:"🧅", napa_cabbage:"🥬"};

export function cropLastWords(crop, farm, thief, plotId, now, dayIndex, random = Math.random) {
    const lines = [...pools[crop.rarity]];
    const yesterday = dayIndex(now) - 1;
    if (farm.waterVisits?.[thief.id] === yesterday && farm.trail?.some(e =>
        e.kind === "watered" && e.by === thief.name && e.plotId === plotId && dayIndex(e.t) === yesterday))
        lines.push("妈妈，这个人昨天还来给我浇过水。");
    if (farm.trail?.some(e => e.kind === "stolen" && e.actorFarmId === thief.id && e.t < now && e.crop === crop.name))
        lines.push("是ta！我哥就是被ta带走的！");
    if (crop.id === "onion") lines.push("等你切开我的时候，你会哭的。我保证。");
    if (crop.id === "napa_cabbage") lines.push("叔叔，你不是说让我慢慢长吗？");
    return `\n${icons[crop.id] ?? "🌱"} ${crop.name}「${lines[Math.floor(random() * lines.length)]}」`;
}
