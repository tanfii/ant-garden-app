import {drawPixelArt} from './pixel-art.js';
import {bonusNames,bonusComplexity,drawBonusArt} from './bonus-art.js';
import {nativeNames,nativeSizes,nativeComplexity,drawNativeArt} from './native-art.js';
import {curatedNames,curatedSizes,curatedComplexity,drawCuratedArt} from './curated-art.js';
import {newNames,newSizes,newComplexity,drawNewArt} from './new-art.js';
import {designedNames,designedSizes,designedComplexity,drawDesignedArt} from './designed48.js';
import {illustratedNames,illustratedSizes,illustratedComplexity,illustratedPacketOffset,drawIllustratedArt} from './illustrated48.js';
export const archiveCount=18+bonusNames.length;
export const curatedStart=archiveCount+nativeNames.length;
export const newStart=curatedStart+curatedNames.length;
export const designedStart=newStart+newNames.length;
export const illustratedStart=designedStart+designedNames.length;
export const latest48Start=illustratedStart+illustratedPacketOffset;
export const artNames=['Пионы','Лесная лиса','Горное озеро','Бабочка','Клубничный торт','Карпы кои','Сова под луной','Космическая ракета','Морская черепаха','Мороженое','Красная панда','Сакура','Лимонад','Рыжий кот','Ирисы','Домик у озера','Зимородок','Морские сокровища',...bonusNames,...nativeNames,...curatedNames,...newNames,...designedNames,...illustratedNames];
export const artComplexity=[...Array(18).fill('original'),...bonusComplexity,...nativeComplexity,...curatedComplexity,...newComplexity,...designedComplexity,...illustratedComplexity];
export const artSizes=[...Array(18).fill(96),...Array(bonusNames.length).fill(64),...nativeSizes,...curatedSizes,...newSizes,...designedSizes,...illustratedSizes];
export function paint(canvas,index){canvas.dataset.builtIn='1';canvas.dataset.nativePrepared=index>=archiveCount?'1':'0';canvas.dataset.curated=index>=illustratedStart?'illustrated48':index>=designedStart?'designed48':index>=newStart?'new':index>=curatedStart?'1':'0';canvas.dataset.strategic=index>=illustratedStart?(index-illustratedStart)%2===0?'1':'0':index>=designedStart?(index-designedStart)%2===0?'1':'0':index>=curatedStart?( (index-curatedStart)%16%2===0?'1':'0'):index>=archiveCount&&(index-archiveCount<147?((index-archiveCount===19)||((index-archiveCount)%2===0&&index-archiveCount!==20)):(index-archiveCount-147)%4<2)?'1':'0';canvas.dataset.nativeSize=String(artSizes[index]);if(!(index<18?drawPixelArt(canvas,index):index<archiveCount?drawBonusArt(canvas,index-18):index<curatedStart?drawNativeArt(canvas,index-archiveCount):index<newStart?drawCuratedArt(canvas,index-curatedStart):index<designedStart?drawNewArt(canvas,index-newStart):index<illustratedStart?drawDesignedArt(canvas,index-designedStart):drawIllustratedArt(canvas,index-illustratedStart)))throw Error('Unknown artwork');}
export function sample(source,size){const scale=Math.min(size/source.width,size/source.height),w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale));const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=!source.dataset?.pixelArt;ctx.drawImage(source,0,0,w,h);const data=ctx.getImageData(0,0,w,h).data;c.width=c.height=1;return {w,h,data};}
