// import { promisify } from '/imports/tools/promisify.js';
import JsBarcode from 'jsbarcode';
import { Canvas } from 'canvas';


export async function genBarcodeImage(elementId, value){

  try{
    const canvas = new Canvas();
    JsBarcode(canvas, ""+value, {
      format: 'CODE128',
      width: 2,
      height: 20,
      background: 'transparent',
      margin: 1,
      fontSize: 12,
    });

    const png = canvas.toBuffer();
    return `<img loading="lazy" id="${elementId}" width="${png.readUInt32BE(16)}" height="${png.readUInt32BE(20)}" src="data:image/png;base64, ${png.toString('base64')}" />`;
  }catch(error){
    console.log("Error generating barcode", error);
  }
}
