/** Chap panel holati shu kalitda saqlanadi (har bir brauzer uchun alohida). */
export const RAIL_KEY = "lms-nav";

/**
 * Sahifa chizilishidan oldin ishlaydi (app/layout.tsx): saqlangan holat <html> ga qoʻyiladi,
 * shuning uchun panel "ochilib-yopilib" sakramaydi.
 */
export const RAIL_SCRIPT = `try{if(localStorage.getItem("${RAIL_KEY}")==="rail")document.documentElement.dataset.nav="rail"}catch(e){}`;
