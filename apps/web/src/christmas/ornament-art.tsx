import type { Card, GuestKind } from "./merge-model";
import type { Decoration, Recipe } from "./workshop";
import wreath from "./shop-art/wreath.png";
import star from "./shop-art/star.png";
import stand from "./shop-art/stand.png";
import bell from "./shop-art/bell.png";
import light from "./shop-art/light.png";
import patch from "./shop-art/patch.png";
import pinecone from "./shop-art/pinecone.png";
import holly from "./shop-art/holly.png";
import snow from "./shop-art/snow.png";
import gingerbread from "./shop-art/gingerbread.png";
import cane from "./shop-art/cane.png";
import goldStar from "./shop-art/gold-star.png";
import bauble from "./shop-art/bauble.png";
import stocking from "./shop-art/stocking.png";
import snowman from "./shop-art/snowman.png";
import deer from "./shop-art/deer.png";
import firTree from "./shop-art/fir-tree.png";
import ribbon from "./shop-art/ribbon.png";
import paper from "./shop-art/paper.png";
import gift from "./shop-art/gift.png";
import rabbit from "./shop-art/rabbit.png";
import bear from "./shop-art/bear.png";
import tailor from "./shop-art/tailor.png";
import traveler from "./shop-art/traveler.png";
import cub from "./shop-art/cub.png";
import squirrel from "./shop-art/squirrel.png";
import baker from "./shop-art/baker.png";
import penguin from "./shop-art/penguin.png";
import fawn from "./shop-art/fawn.png";
import fox from "./shop-art/fox.png";

export const art: Record<Recipe["base"] | Decoration | Recipe["wrap"], string> = {
  松枝圈: wreath, 毛毡星: star, 木底座: stand,
  铜铃: bell, 灯珠: light, 刺绣贴: patch,
  松果: pinecone, 冬青果: holly, 雪花: snow,
  姜饼人: gingerbread, 糖果杖: cane, 金星: goldStar, 蓝彩球: bauble,
  圣诞袜: stocking, 雪人: snowman, 驯鹿: deer, 小树: firTree,
  红带: ribbon, 棉纸: paper, 礼盒: gift,
};

export function Ornament({ card }: { card: Card }) {
  return <img src={{ pinecone, bell, star, ribbon, gift }[card]} alt="" draggable={false}/>;
}

export function GuestPortrait({ kind }: { kind: GuestKind }) {
  return <img className="guest-portrait" src={{ rabbit, bear, fox, tailor, traveler, cub, squirrel, baker, penguin, fawn }[kind]} alt="" draggable={false}/>;
}
