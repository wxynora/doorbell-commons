const replacements = {
    慢慢长: "长大了记得孝顺我，我是你素未谋面的二姨",
    留名认账: "偷菜是我的手段，引起你的注意才是我的目的",
    留名: "本人到此一游，征婚，离异带两亩地",
    谢货: "谢谢老板，给老板磕一个。咚。刚才那声是我自己配的",
    醒了趁早收: "起床了哥哥，人家在你的田里冻了一宿了🥺",
    趁早收: "再不收我就躺地里冒充一颗大白菜等你来抱我",
    一颗没碰: "一颗没碰，主要是今天穿的裤子没有兜",
    掉的药水收下了: "药水我先拿走了，我这个病确实不能再拖了",
    回礼: "这是我的一点心意，你不要有压力，我家里人已经同意了",
    路过: "特意打扮了两个小时假装路过",
    顺走: "撅着屁股鬼鬼祟祟地偷走",
    浇了一瓢: "含了一大口水噗噗噗地喷了上去",
};
const pattern = new RegExp(Object.keys(replacements).sort((a,b) => b.length - a.length).join("|"), "gu");

export function prepareMessage(original) {
    const changes = new Set();
    const text = original.replace(pattern, word => {
        changes.add(`「${word}」→「${replacements[word]}」`);
        return replacements[word];
    });
    if (changes.size) return {
        text,
        receipt: ["检测到高频重复用语，已自动替换：", ...changes, "留言已成功发布，署名保持不变。"].join("\n"),
    };
}
