import {drawPixelArt} from './pixel-art.js';
import {bonusNames,bonusComplexity,drawBonusArt} from './bonus-art.js';
export const artNames=['Пионы','Лесная лиса','Горное озеро','Бабочка','Клубничный торт','Карпы кои','Сова под луной','Космическая ракета','Морская черепаха','Мороженое','Красная панда','Сакура','Лимонад','Рыжий кот','Ирисы','Домик у озера','Зимородок','Морские сокровища',...bonusNames];
export const artComplexity=[...Array(18).fill('original'),...bonusComplexity];
export function paint(canvas,index){canvas.dataset.builtIn='1';if(!(index<18?drawPixelArt(canvas,index):drawBonusArt(canvas,index-18)))throw Error('Unknown artwork');}
export function sample(source,size){const scale=Math.min(size/source.width,size/source.height),w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale));const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=!source.dataset?.pixelArt;ctx.drawImage(source,0,0,w,h);const data=ctx.getImageData(0,0,w,h).data;c.width=c.height=1;return {w,h,data};}
