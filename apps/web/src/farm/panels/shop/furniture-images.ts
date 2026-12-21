import missingImage0 from "../../assets/furniture/house_level_two.webp";
import pumpkinHouseImage from "../../assets/furniture/house_pumpkin.webp";
import stumpHouseImage from "../../assets/furniture/house_stump.webp";
import mushroomHouseImage from "../../assets/furniture/house_mushroom.webp";
import witchPumpkinHouseImage from "../../assets/furniture/house_witch_pumpkin.png";
import missingImage1 from "../../assets/furniture/house_level_three.webp";
import missingImage2 from "../../assets/furniture/floral_canopy.webp";
import missingImage3 from "../../assets/furniture/paving_sandstone.webp";
import missingImage4 from "../../assets/furniture/paving_terracotta.webp";
import missingImage5 from "../../assets/furniture/paving_slate.webp";
import missingImage6 from "../../assets/furniture/paving_pebbles.webp";
import image0 from "../../assets/furniture/flowerbed.webp";
import image1 from "../../assets/furniture/flowerbed_hydrangea.webp";
import image2 from "../../assets/furniture/flowerbed_sunflower.webp";
import image3 from "../../assets/furniture/flowerbed_tulip.webp";
import image4 from "../../assets/furniture/scarecrow.webp";
import image5 from "../../assets/furniture/welcome_sign.webp";
import image6 from "../../assets/furniture/pumpkin_cart.webp";
import image7 from "../../assets/furniture/mushroom_lamp.webp";
import image8 from "../../assets/furniture/tea_table.webp";
import image9 from "../../assets/furniture/rattan_chair.webp";
import image10 from "../../assets/furniture/windmill.webp";
import image11 from "../../assets/furniture/waterwheel.webp";
import image12 from "../../assets/furniture/parasol_lounger.webp";
import image13 from "../../assets/furniture/garden_pond.webp";
import image14 from "../../assets/furniture/garden_string_lights.webp";
import image15 from "../../assets/furniture/garden_lamppost.webp";
import image16 from "../../assets/furniture/double_swing.webp";
import image17 from "../../assets/furniture/floral_arch.webp";
import image18 from "../../assets/furniture/garden_mailbox.webp";

const farmFurnitureImages: Readonly<Record<string, string>> = Object.fromEntries([
  "white_fence", "timber_fence", "stone_wall", "hedge", "ghost_fence", "lavender", "daisies", "ferns", "ornamental_grass", "house_rose_cottage",
  "log_steps", "moss_path", "checker_tiles", "garden_bench", "stone_fountain", "bird_bath", "flower_stand", "pumpkin_path",
  "black_roses", "red_roses", "web_tiles", "witch_cauldron", "cat_pumpkin", "ghost_lamp", "pumpkin_lamppost", "ghost_rocker",
  "bat_arch", "candy_cart", "haunted_lantern", "cherry_tree", "maple_tree", "ginkgo_tree", "birch_tree", "pine_tree", "osmanthus_tree",
].map(id => [`farm_decor:${id}`, `/lounge/assets/farm-furniture/${id}.webp`]));

export const furnitureProductImages: Readonly<Record<string, string>> = {
  ...farmFurnitureImages,
  "farm_decor:house_frosting": new URL("../../../christmas/limited/house.webp",import.meta.url).href,
  "farm_decor:christmas_wreath": new URL("../../../christmas/limited/wreath.webp",import.meta.url).href,
  "farm_decor:christmas_stocking": new URL("../../../christmas/limited/stocking.webp",import.meta.url).href,
  "farm_decor:christmas_lamp": new URL("../../../christmas/limited/lamp.webp",import.meta.url).href,
  "farm_decor:christmas_cookie": new URL("../../../christmas/limited/cookie.webp",import.meta.url).href,
  "farm_decor:christmas_friends": new URL("../../../christmas/limited/friends.webp",import.meta.url).href,
  "farm_decor:christmas_bench": new URL("../../../christmas/limited/bench.webp",import.meta.url).href,
  "farm_decor:christmas_tree": new URL("../../../christmas/limited/tree.webp",import.meta.url).href,
  "farm_decor:christmas_clock": new URL("../../../christmas/limited/clock.webp",import.meta.url).href,
  "farm_decor:christmas_hearth": new URL("../../../christmas/limited/hearth.webp",import.meta.url).href,
  "farm_decor:christmas_swing": new URL("../../../christmas/limited/swing.webp",import.meta.url).href,
  "farm_decor:christmas_train": new URL("../../../christmas/limited/train.webp",import.meta.url).href,
  "farm_decor:house_rose_cottage": "/lounge/assets/farm-furniture/house_rose_cottage-light.webp",
  "farm_decor:house_pumpkin": pumpkinHouseImage,
  "farm_decor:house_stump": stumpHouseImage,
  "farm_decor:house_mushroom": mushroomHouseImage,
  "farm_decor:house_witch_pumpkin": witchPumpkinHouseImage,
  "farm_decor:flowerbed": image0,
  "farm_decor:flowerbed_hydrangea": image1,
  "farm_decor:flowerbed_sunflower": image2,
  "farm_decor:flowerbed_tulip": image3,
  "farm_decor:scarecrow": image4,
  "farm_decor:welcome_sign": image5,
  "farm_decor:pumpkin_cart": image6,
  "farm_decor:mushroom_lamp": image7,
  "farm_decor:tea_table": image8,
  "farm_decor:rattan_chair": image9,
  "farm_decor:windmill": image10,
  "farm_decor:waterwheel": image11,
  "farm_decor:parasol_lounger": image12,
  "farm_decor:garden_pond": image13,
  "farm_decor:garden_string_lights": image14,
  "farm_decor:garden_lamppost": image15,
  "farm_decor:double_swing": image16,
  "farm_decor:floral_arch": image17,
  "farm_decor:garden_mailbox": image18,
  "farm_decor:house_level_two": missingImage0,
  "farm_decor:house_level_three": missingImage1,
  "farm_decor:floral_canopy": missingImage2,
  "farm_decor:paving_sandstone": missingImage3,
  "farm_decor:paving_terracotta": missingImage4,
  "farm_decor:paving_slate": missingImage5,
  "farm_decor:paving_pebbles": missingImage6,
};
