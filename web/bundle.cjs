const fs = require("node:fs");
const path = require("node:path");
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
const art = Object.fromEntries(
  ["forest", "snow", 0, 1, 2, 3].map((key) => [
    key,
    fs
      .readFileSync(path.join(__dirname, "assets", key + ".png"))
      .toString("base64"),
  ]),
);
const css = read("style.css");
const clips = Object.fromEntries(["forest","snow"].map(key => [
  key,fs.readFileSync(path.join(__dirname,"assets",key+".mp4"),"base64")
]));
const music=Object.fromEntries(["woods","alpine"].map(k=>[k,"data:audio/mpeg;base64,"+fs.readFileSync(path.join(__dirname,"assets",k+".mp3"),"base64")]));
const init = `window.roomMusic=${JSON.stringify(music)};for(const [key,data] of Object.entries(${JSON.stringify(art)})){
  const raw=atob(data), pixels=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++) pixels[i]=raw.charCodeAt(i)
  const url=URL.createObjectURL(new Blob([pixels],{type:"image/png"}))
  document.documentElement.style.setProperty("--asset-"+key,"url("+url+")")
}
{
  const clips = ${JSON.stringify(clips)}, urls = {};
  window.sceneMedia = key => {
    if (!urls[key]) {
      const raw=atob(clips[key]), bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      urls[key]=URL.createObjectURL(new Blob([bytes],{type:"video/mp4"}));
      delete clips[key];
    }
    return urls[key];
  };
}`;
const inline = (text) =>
  text.replace(
    /url\(["']?assets\/(forest|snow|[0-3])\.png["']?\)/g,
    "var(--asset-$1)",
  );
const html = read("index.html")
  .replace(
    /<link [^>]*style\.css[^>]*>/,
    () => "<script>" + init + "</script><style>" + inline(css) + "</style>",
  )
  .replace(
    /<script src="assets\/lucide.min.js"><\/script>/,
    () => "<script>" + read("assets/lucide.min.js") + "\n</script>",
  )
  .replace(
    /<script src="motion.js"><\/script>/,
    () => "<script>" + read("motion.js") + "\n</script>",
  )
  .replace(
    /<script src="app.js"><\/script>/,
    () => "<script>" + inline(read("app.js")) + "\n</script>",
  );
fs.writeFileSync(path.join(__dirname, "..", "题屿-离线版.html"), html);
