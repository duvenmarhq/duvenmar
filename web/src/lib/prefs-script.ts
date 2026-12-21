/**
 * Runs before first paint: applies saved theme (cookie "theme": dark|light|system)
 * and time preference (cookie "tz": utc|local) to <html> without a flash.
 * Kept as one fixed string so the CSP can allow it by hash.
 */
export const PREFS_SCRIPT = `(function(){try{var d=document.documentElement,c=document.cookie,m=c.match(/(?:^|; )theme=([^;]*)/),t=m?decodeURIComponent(m[1]):"dark";if(t==="system"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}d.setAttribute("data-theme",t==="light"?"light":"dark");var z=c.match(/(?:^|; )tz=([^;]*)/);d.setAttribute("data-tz",z&&z[1]==="local"?"local":"utc")}catch(e){}})()`;
