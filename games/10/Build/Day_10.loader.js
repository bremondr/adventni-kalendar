// PLACEHOLDER for the Unity loader of day 10. It fakes createUnityInstance() so the calendar can be
// tried before the real game exists. A real Unity WebGL build (Build/Day_10.loader.js, ...) replaces
// this whole folder; remove day 10 from placeholders.json when you do.
window.createUnityInstance = function (canvas, config, onProgress) {
  var w = canvas.width || 960, h = canvas.height || 600;
  canvas.width = w;
  canvas.height = h;
  var ctx = canvas.getContext("2d");
  if (ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1c2740");
    g.addColorStop(1, "#0d1424");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.fillStyle = "#e6ebf5";
    ctx.font = "700 " + Math.round(h * 0.09) + "px system-ui, sans-serif";
    ctx.fillText("Zástupná hra dne 10", w / 2, h * 0.46);
    ctx.fillStyle = "#9aa6bf";
    ctx.font = Math.round(h * 0.045) + "px system-ui, sans-serif";
    ctx.fillText("Tady bude hra. Heslo dne ti dá Ondra.", w / 2, h * 0.56);
  }
  if (onProgress) onProgress(1);
  return Promise.resolve({
    Quit: function () { return Promise.resolve(); },
    SetFullscreen: function () {}
  });
};
