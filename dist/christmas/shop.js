// Christmas 2026 candidate rules, ported from the local merge-model prototype.
import { matches, decorationsFor, nightlyArrivals } from "./workshop.js";
export const cardNames = {
    pinecone: "松果香包",
    bell: "蝴蝶结门铃",
    ribbon: "缎带手作包",
    gift: "冬青礼盒",
    star: "金箔树顶星"
};
const basePrices = {
    pinecone: 9,
    bell: 13,
    ribbon: 10,
    gift: 16,
    star: 20
};
const regulars = [
    {
        name: "小鹭",
        kind: "rabbit",
        want: "姨姨家后面是片林子。一拉开她的抽屉，就像又走进了林间。",
        favorite: "pinecone",
        thanks: "她一闻就会知道是我挑的。"
    },
    {
        name: "灰背",
        kind: "bear",
        want: "我在厨房揉面，背对着店门。昨天又让人站了好久。",
        favorite: "bell",
        thanks: "这下隔着厨房也能听见有人来啦。"
    },
    {
        name: "迟迟",
        kind: "fox",
        want: "弟弟总把拆下来的东西系在手腕上。远远看，像一小簇火。",
        favorite: "ribbon",
        thanks: "我猜他会先剪一小段，系在自己手上。"
    },
    {
        name: "河边裁缝",
        kind: "tailor",
        want: "河对岸也能看见我家的窗。今晚想让树梢比夜空多亮一点。",
        favorite: "star",
        thanks: "明早路过的话，抬头看看我的窗。"
    },
    {
        name: "提灯的旅人",
        kind: "traveler",
        want: "回家的车可挤了，给朋友的那份惊喜，千万别压坏了。",
        favorite: "gift",
        thanks: "等他接到我的时候，我想把礼物先塞过去。"
    },
    {
        name: "找星星的小熊",
        kind: "cub",
        want: "今年我够得着最高的树枝啦！今晚想把夜空搬一点下来。",
        favorite: "star",
        thanks: "我要举着跑回家，叫他们给我留那把凳子。"
    }
];
export const evenings = [
    "初雪开张",
    "窗边来信",
    "灯下夜市",
    "平安夜",
    "圣诞日"
];
export const goals = [
    {
        seconds: 180,
        target: 65
    },
    {
        seconds: 165,
        target: 72
    },
    {
        seconds: 150,
        target: 78
    },
    {
        seconds: 135,
        target: 84
    },
    {
        seconds: 120,
        target: 90
    }
];
export function goalFor(evening) {
    return goals[evening % goals.length];
}
export function timeLeft(evening, deadline, now) {
    return deadline === null ? goalFor(evening).seconds : Math.max(0, Math.ceil((deadline - now) / 1000));
}
const holiday = [
    {
        name: "小鹭",
        kind: "rabbit",
        want: "给姨姨捏了一朵小花。装进行李的时候，可别把花瓣压扁啦。",
        favorite: "gift",
        thanks: "盒子里还藏了我写的小纸条。"
    },
    {
        name: "灰背",
        kind: "bear",
        want: "今晚我扶梯子，妹妹指挥。她说树尖那儿还缺一颗夜空里的东西。",
        favorite: "star",
        thanks: "梯子已经靠在树旁了！"
    },
    {
        name: "迟迟",
        kind: "fox",
        want: "弟弟病了，去不了山里。想让他闭上眼也像踩在落针上。",
        favorite: "pinecone",
        thanks: "他肯定以为家里长了棵树。"
    },
    {
        name: "河边裁缝",
        kind: "tailor",
        want: "最后一双袜子缝好了。袜口想打个结，和炉火一个颜色。",
        favorite: "ribbon",
        thanks: "袜口的蝴蝶结就靠它了。"
    },
    {
        name: "提灯的旅人",
        kind: "traveler",
        want: "雪太大，接我的人怕看不清。我想让他闭上眼也认得我的脚步。",
        favorite: "bell",
        thanks: "朋友一听就知道我到了。"
    },
    {
        name: "找星星的小熊",
        kind: "cub",
        want: "刚烤好的饼干，怕在路上碎掉。还想让人一打开就闻到姜香。",
        favorite: "gift",
        thanks: "最上面这块留给你。"
    }
];
const visitors = [
    {
        name: "松鼠邮差",
        kind: "squirrel",
        favorite: "bell",
        want: "巷子里的孩子可灵啦。我的邮包一晃，他们就跑出来接信了。",
        thanks: "刚拐进小巷，就有三双小手从门缝里伸出来接信啦。"
    },
    {
        name: "面包师麦麦",
        kind: "baker",
        favorite: "gift",
        want: "给爷爷的饼干叠了三层。一路颠回去，可别散了架。",
        thanks: "爷爷把礼盒摆在柜台上，逢人就说是他那袋面粉做的。"
    },
    {
        name: "企鹅团团",
        kind: "penguin",
        favorite: "star",
        want: "冰场边那棵树，天一黑就找不见树尖了。真想在冰里也看见它。",
        thanks: "冰上也映出一颗星。我滑到哪儿，它就跟到哪儿。"
    },
    {
        name: "松鼠邮差",
        kind: "squirrel",
        favorite: "pinecone",
        want: "她搬去海边了，信里说，最想念雪落在针叶上那股清香。",
        thanks: "信封有点鼓，刚好能装下一小片松林。"
    },
    {
        name: "小鹿榛榛",
        kind: "fawn",
        favorite: "gift",
        want: "爸爸的雪橇一路颠，给他的小惊喜得稳稳当当地躺在里面。",
        thanks: "爸爸猜了半天。盒子里是我给他织的两只护耳，一大一小。"
    },
    {
        name: "面包师麦麦",
        kind: "baker",
        favorite: "pinecone",
        want: "推门全是黄油味。想让客人进门时，先闻到山里的冬天。",
        thanks: "客人问我是不是烤了座森林。我偷偷多送了他一块树形饼干。"
    },
    {
        name: "企鹅团团",
        kind: "penguin",
        favorite: "star",
        want: "妹妹的小树才翅膀高。她说睡前也想在树梢看见夜空。",
        thanks: "她把小树挪到了床头，说今晚要陪星星一起睡。"
    }
];
const schedules = [
    [
        0,
        1,
        2,
        3,
        4,
        5
    ],
    [
        12,
        8,
        5,
        6,
        7,
        9
    ],
    [
        2,
        4,
        13,
        1,
        3,
        11
    ],
    [
        14,
        9,
        10,
        5,
        15,
        2
    ],
    [
        16,
        17,
        18,
        10,
        0,
        7
    ]
];
const customers = [
    ...regulars,
    ...holiday,
    ...visitors
];
export function startShop(evening = 0, tips = 0) {
    return {
        evening,
        timedOut: false,
        phase: "ready",
        coins: 18 + tips,
        sales: []
    };
}
export function openDoors(shop) {
    return shop.phase === "ready" ? {
        ...shop,
        phase: "serving"
    } : shop;
}
export function guestAt(shop) {
    if (shop.phase !== "serving") return undefined;
    const index = schedules[shop.evening % evenings.length][shop.sales.length];
    return customers[index];
}
function followUp(guest, card) {
    if (card === "star" && guest.name === "找星星的小熊") return "星星有点歪，但那是我自己踩着凳子挂的。给你带了块姜饼，边边有点焦。";
    if (card === "star" && guest.name === "河边裁缝") return "昨晚我没拉窗帘。河对岸也看得见那颗星星呢。";
    if (visitors.includes(guest)) return guest.thanks;
    return ({
        pinecone: "一打开抽屉，整个房间都闻得到冬天的松香。",
        ribbon: "缎带还剩一小截，正好给你系在这张卡片上。",
        star: "树上的星星亮了，窗玻璃里还映着第二颗。",
        gift: "拆礼物时大家都舍不得撕破纸，最后把盒子也留下了。",
        bell: "今天铃声一响，家里三个脑袋一起转向门口。"
    })[card];
}
export function taste(guest, evening) {
    const day = evening % evenings.length;
    const [, sweets, lights, winter, christmas] = nightlyArrivals;
    switch(guest.name){
        case "松鼠邮差":
            return {
                pair: "混搭",
                detail: "糖果杖"
            };
        case "面包师麦麦":
            return {
                pair: "对称",
                detail: "姜饼人"
            };
        case "企鹅团团":
            return {
                pair: "对称",
                detail: "雪人"
            };
        case "小鹿榛榛":
            return {
                pair: "混搭",
                detail: "驯鹿"
            };
        case "小鹭":
            return {
                pair: "对称",
                detail: day >= 4 ? christmas[1] : day >= 1 ? sweets[0] : "松果"
            };
        case "灰背":
            return {
                pair: "混搭",
                detail: day >= 4 ? christmas[0] : day >= 1 ? sweets[1] : "冬青果"
            };
        case "迟迟":
            return {
                pair: "混搭",
                detail: day >= 3 ? winter[1] : "雪花"
            };
        case "河边裁缝":
            return {
                pair: "对称",
                detail: day >= 3 ? winter[0] : "灯珠"
            };
        case "提灯的旅人":
            return {
                pair: "混搭",
                detail: day >= 2 ? lights[1] : "松果"
            };
        default:
            return {
                pair: "对称",
                detail: day >= 2 ? lights[0] : "雪花"
            };
    }
}
export function customQuote(shop, item, available=decorationsFor(shop.evening)) {
    const guest = guestAt(shop);
    if (!guest || !item.sides) return null;

    if (item.sides.some((piece)=>piece !== null && !available.includes(piece))) return null;
    const [l, r] = item.sides;
    const { detail, pair } = taste(guest, shop.evening);
    const pattern = Boolean(l && r && (l === r ? "对称" : "混搭") === pair);
    const accent = item.sides.includes(detail);
    const has = piece=>item.trim===piece || l===piece || r===piece;
    const matched = matches(item).includes(guest.favorite)
      || (guest.favorite==="star" && has("金星") && has("灯珠"))
      || (guest.favorite==="pinecone" && has("小树"))
      || (guest.favorite==="gift" && item.base==="木底座" && item.wrap==="棉纸");
    const price = matched ? basePrices[guest.favorite] + (pattern ? 3 : 0) + (accent ? 3 : 0) : 3;
    const cost = 3 + Number(!!l) + Number(!!r);
    return {
        matched, card: guest.favorite,
        price,
        cost,
        pattern,
        accent
    };
}
export function makeToOrder(shop, item) {
    const guest = guestAt(shop);
    const quote = customQuote(shop, item);
    if (!guest || !quote || shop.coins < quote.cost) return shop;
    const { card, price, cost } = quote;
    const sale = {
        guest: guest.name,
        card,
        price,
        cost,
        custom: item,
        note: quote.matched ? followUp(guest, card) : "跟我想的有点不一样，不过还是想带回去。"
    };
    const sales = [
        ...shop.sales,
        sale
    ];
    return {
        ...shop,
        sales,
        coins: shop.coins + price - cost,
        phase: sales.length === schedules[shop.evening % evenings.length].length ? "closed" : "serving"
    };
}
export function totals(shop) {
    const revenue = shop.sales.reduce((sum, sale)=>sum + sale.price, 0);
    return {
        count: shop.sales.length,
        revenue,
        profit: revenue - shop.sales.reduce((sum, sale)=>sum + sale.cost, 0),
        met: revenue >= goalFor(shop.evening).target,
        savings: Math.floor(shop.coins / 10)
    };
}
