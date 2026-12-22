// The sky follows the visitor's own clock: no location permission or external service needed.
(() => {
  const root = document.documentElement
  const skies = [
    { hour: 0, colors: ["#111c35", "#24344f", "#35455e"] },
    { hour: 5, colors: ["#283854", "#5e627e", "#9a8390"] },
    { hour: 7, colors: ["#92b7d3", "#d4dce0", "#f3d8c8"] },
    { hour: 10, colors: ["#81b3d6", "#bad5e5", "#e3edf0"] },
    { hour: 13, colors: ["#78aace", "#b1cfe1", "#dfe9eb"] },
    { hour: 16, colors: ["#a0b7cc", "#d5ced1", "#ecd7c8"] },
    { hour: 18, colors: ["#636f98", "#b19ba9", "#dfb9a5"] },
    { hour: 20, colors: ["#23314e", "#3e4d69", "#626781"] },
    { hour: 24, colors: ["#111c35", "#24344f", "#35455e"] },
  ]
  const rgb = (hex) => hex.match(/[a-f\d]{2}/gi).map((value) => parseInt(value, 16))
  const luminance = (color) => color.reduce((sum, channel, i) => {
    const value = channel / 255
    return sum + (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]
  }, 0)
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

  function updateSky() {
    const now = new Date()
    // ?at=18 shows the sky at that hour
    const at = window.location ? new URLSearchParams(window.location.search).get("at") : null
    const hour = at !== null && at >= 0 && at < 24 ? +at : now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600
    const next = skies.findIndex((sky) => sky.hour > hour)
    const start = skies[next - 1]
    const end = skies[next]
    const progress = (hour - start.hour) / (end.hour - start.hour)
    let colors = start.colors.map((color, i) => {
      const target = rgb(end.colors[i])
      return rgb(color).map((value, channel) => Math.round(value + (target[channel] - value) * progress))
    })
    const brightness = colors.map(luminance)
    const darkText = [14, 23, 36]
    const lightText = [249, 250, 253]
    const darkContrast = Math.min(...brightness.map((value) => contrast(value, luminance(darkText))))
    const lightContrast = Math.min(...brightness.map((value) => contrast(value, luminance(lightText))))
    const isDark = lightContrast > darkContrast
    const text = isDark ? lightText : darkText
    // Keep every part of the gradient readable, including the twilight crossover.
    const textBrightness = luminance(text)
    const target = isDark ? 0 : 255
    while (colors.some((color) => contrast(luminance(color), textBrightness) < 5)) {
      colors = colors.map((color) => color.map((channel) => Math.round(channel + (target - channel) * 0.05)))
    }
    colors.forEach((color, i) => root.style.setProperty(`--sky-${i}`, `rgb(${color.join(", ")})`))
    root.style.setProperty("--text", `rgb(${text.join(", ")})`)
    root.style.setProperty("--line", `rgba(${text.join(", ")}, 0.2)`)
    root.style.colorScheme = isDark ? "dark" : "light"
    document.querySelector?.("meta[name=theme-color]")?.setAttribute("content", `rgb(${colors[0].join(", ")})`)
    root.classList.toggle("dark", isDark)
    window.skyNow = { hour, colors, isDark }
    window.dispatchEvent(new Event("skychange"))
  }

  // Keep the sky in phase across page loads and back/forward cache restores.
  function syncSkyMotion() {
    const now = Date.now()
    for (const animation of document.getAnimations()) {
      if (animation.animationName?.startsWith("sky-")) {
        // there and back is one full cycle
        animation.currentTime = now % (animation.effect.getTiming().duration * 2)
      }
    }
  }
  document.addEventListener("DOMContentLoaded", syncSkyMotion)
  window.addEventListener("pageshow", (event) => { if (event.persisted) syncSkyMotion() })
  updateSky()
  window.setInterval(updateSky, 60_000)
  document.addEventListener("visibilitychange", () => { if (!document.hidden) updateSky() })

  // Layout differs with 3D, so decide before the first paint.
  root.classList.add("js")
  let flat = false
  try { flat = sessionStorage.getItem("flat") === "1" } catch {}
  if (window.WebGL2RenderingContext && !flat) root.classList.add("gl")
})()
