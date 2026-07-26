import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import ReactiveMethod from '/imports/tools/reactiveMethod.js';
import filesize from 'filesize';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';
// TODO check out https://github.com/ccorcos/meteor-clientside-image-manipulation for more features on image manipulation
// TODO check out https://hacks.mozilla.org/2012/02/creating-thumbnails-with-drag-and-drop-and-html5-canvas/ for more client-side processing

//console.log("LOAD fileTools.js");

const FileTools = { // import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
  checkExtension(files, extensions) {
    check(files, Match.OneOf(FileList, Array, Object));
    check(extensions, Match.OneOf(Array, String));
    if (!(extensions instanceof Array))
      extensions = [extensions];
    for (let i = 0; i < files.length; i++)
      if (extensions.indexOf(files[i].name.substring(files[i].name.lastIndexOf(".") + 1, files[i].name.length)) === -1) {
        if(Meteor.isServer) throwError(5150);
        else if(Meteor.isClient){
          async function processClientError(){
            const { processError, processErrorLoc } = await import('/imports/tools/client/processError.js');
            processError(new Meteor.Error(5150, Locale.translate('error_5150')),290);
          }
          processClientError();
        }
        return false;
      }
    return true;
  },
  checkSize(files, sizeLimit) {
    check(files, Match.OneOf(FileList, Array, Object));
    check(sizeLimit, Match.OneOf(Number, String));
    for (let i = 0; i < files.length; i++){
      if (files[i].size > sizeLimit) {
        if (Meteor.isServer) throwError(5151);
        else if(Meteor.isClient){
          async function processClientError(){
            const { processError, processErrorLoc } = await import('/imports/tools/client/processError.js');
            processError(new Meteor.Error(5151, Locale.translate('error_5151')),291);
          };
          processClientError();
        }
        return false;
      }
    }
    return true;
  },
  formats: {
    images: ["image/gif", "image/png", "image/jpeg", "image/bmp", "image/webp"],
    audio: ["audio/mpeg", "audio/mp3", "audio/ogg", "application/ogg", "audio/wave", "audio/wav", "audio/x-wav", "audio/x-pn-wav", "audio/webm", "audio/aiff", "audio/x-aiff", "audio/midi", "audio/opus", "audio/flac"],
    video: ["video/webm", "video/ogg", "application/ogg", "video/mp4", "video/mpeg", "video/mov"],
  },
  fileSizes: {
    profileAvatar: 200 * 1024, //200KB
    icon: 2 * 1024 * 1024, // 2MB
    document: 200 * 1024 * 1024, //200MB
    file: 1 * 1024 * 1024 * 1024, //1 GB
    inText: 51200, // 50KB
  },
  formatFileSize: function(size){
    if(!size){
      return 0;
    }else{
      //check https://www.npmjs.com/package/filesize for options
      const format = Locale.translate("filesize_options");
      if(format && s.startsWith(format, '{')){
        return filesize(size || 0, JSON.parse(format));
      }else{
        return filesize(size || 0);
      }
    }
  },
  getFileName: function (url) {
    if(url){
      const arrPartsOfUrl = url.split('/');
      return arrPartsOfUrl[arrPartsOfUrl.length - 1];
    }
  },
  getExtension: function (url) {
    if (url) {
      const arrPartsOfUrl = url.split('.');
      return arrPartsOfUrl[arrPartsOfUrl.length - 1].toLowerCase();
    }
  },
  isFileOfType: function (url, extensions) {
    if (extensions) {
      if (_.isArray(extensions)) {
        return !!~extensions.indexOf(FileTools.getExtension(url));
      } else {
        return !!~extensions.split(',').indexOf(FileTools.getExtension(url));
      }
    } else return false;
  },
  officeExtensions: ["accda","accdb","accdc","accde","accdp","accdr","accdt","accdu","acl","ade","asd","cnv","crtx","doc","docm","docx","dot","dotm","dotx","grv","h1q","iaf","laccdb","maf","mam","maq","mar","mat","maw","mda","mdb","mde","mdt","mdw","mpd","mpp","mpt","mso","oab","obi","oft","olm","one","onepkg","ops","ost","pa","pip","pot","potm","potx","ppa","ppam","pps","ppsm","ppsx","ppt","pptm","pptx","prf","pst","pub","puz","rpmsg","sldm","sldx","slk","snp","svd","thmx","vdx","vsd","vsdx","vss","vst","vsx","vtx","wbk","wll","xar","xl","xla","xlam","xlb","xlc","xll","xlm","xls","xlsb","xlsm","xlsx","xlt","xltm","xltx","xlw","xsf","xslb","xsn"],
  dataURItoBlob(dataURI) {
    // convert base64/URLEncoded data component to raw binary data held in a string
    let byteString;
    if (dataURI.split(',')[0].indexOf('base64') >= 0)
      byteString = atob(dataURI.split(',')[1]);
    else
      byteString = unescape(dataURI.split(',')[1]);

    // separate out the mime component
    const mimeString = dataURI.split(',')[0].split(':')[1].split(';')[0];

    // write the bytes of the string to a typed array
    let ia = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ia], { type: mimeString });
  },
  loadImageFile: function(file){
    return new Promise(function(resolve, reject){
      try{
        const img = document.createElement("img"); //we create a temp img tag to place our picture there for the canvas
        const filereader = new FileReader();
        filereader.onloadend = (finishedLoading) => {img.src = finishedLoading.target.result;};
        img.onload = (event) => {resolve(img);};
        filereader.readAsDataURL(file);
      }catch(error){
        reject(error);
      }
    });
  },
  calculateImageSize: function(imgWidth, imgHeight, targetMaxWidth, targetMaxHeight){ //FileTools.calculateImageSize(imgWidth, imgHeight, targetMaxWidth, targetMaxHeight)
    let height, width;
    // adjust the size of the shortest member to maintain ratio and keep within max boundaries
    if(imgWidth > imgHeight){
      const MAX_WIDTH = Math.min(targetMaxWidth, imgWidth);
      height = imgHeight * (MAX_WIDTH / imgWidth);
      width = MAX_WIDTH;
    }else{
      const MAX_HEIGHT = Math.min(targetMaxHeight, imgHeight);
      height = MAX_HEIGHT;
      width = imgWidth * (MAX_HEIGHT / imgHeight);
    }

    return {width: Math.round(width * 100) / 100, height: Math.round(height * 100) / 100}; // return only integers
  },
  resizeImage: function(img, fileType, targetMaxWidth = 2500, targetMaxHeight = 1600, quality = 0.75){ //FileTools.resizeImage(img, fileType, targetMaxWidth = 2500, targetMaxHeight = 1600, quality = 0.75);
    //{quality: number 0-1, size: String (75x75....200x200)}
    //quality: 0, best compression, worst quality || quality: 1, worst compression, best quality
    //size: WIDTHxHEIGHT, String will be split at "x" and width and height parsed, will be resized as wanted

    const canvas = document.createElement("canvas"); //we create a temp canvas which we will use for image manipulation
    const ctx = canvas.getContext("2d"); //grab canvas context
    ctx.drawImage(img, 0, 0);  // draw this image in a <canvas> element to pre-process the file content

    const {width, height} = FileTools.calculateImageSize(img.width, img.height, targetMaxWidth, targetMaxHeight);

    canvas.width = width; canvas.height = height;
    ctx.drawImage(img, 0, 0, width, height);

    return {
      width, height,
      dataURL: canvas.toDataURL(fileType, quality)
    }; //we grab our image from the canvas as a compressed image with original type
  },
  resizeBase64ImageIfNecessary: async function(base64, fileType, maxSizeAllowed){ //await FileTools.resizeBase64ImageIfNecessary(base64, maxSizeAllowed);
    if(base64.length > maxSizeAllowed){
      console.log("resizing image, too big", base64.length, maxSizeAllowed);
      return new Promise(function(resolve, reject){
        try{
          const img = new Image();
          img.onload = ()=>{
            const width = img.width, height = img.height;
            let reductionFactor = (img.width+img.height)/(maxSizeAllowed/55);
            let newBase64 = FileTools.resizeImage(img, fileType, Math.round(width/reductionFactor), Math.round(height/reductionFactor), 0.75).dataURL;
            console.log("resize try 1", {img, length: newBase64.length, newBase64});
            if(newBase64.length < maxSizeAllowed){
              resolve({base64: newBase64, resized: true});
            }else{
              // welp, the resize failed, probably an encoding quality thing...
              // try again ? quality 0.5 and additional reduction factor ?
              reductionFactor += (newBase64.length/base64.length); // increase reduction factor by the difference
              newBase64 = FileTools.resizeImage(img, fileType, Math.round(width/reductionFactor), Math.round(height/reductionFactor), 0.75).dataURL;
              console.log("resize try 2", {img, length: newBase64.length, newBase64});
              if(newBase64.length < maxSizeAllowed){
                resolve({base64: newBase64, resized: true});
              }else{
                // welp, the resize failed again...
                // try again ? quality 0.25 and additional reduction factor ?
                reductionFactor += (newBase64.length/base64.length); // increase reduction factor again, by the difference again
                newBase64 = FileTools.resizeImage(img, fileType, Math.round(width/reductionFactor), Math.round(height/reductionFactor), 0.75).dataURL;
                console.log("resize try 3", {img, length: newBase64.length, newBase64});
                if(newBase64.length < base64.length){
                  resolve({base64: newBase64, resized: true});
                }else{
                  // welp, the resize failed. keep this... maybe log it to be able to analyse...
                  Meteor.call("logError", {error: "image resize failed", reason: "Image resize kept coming bigger than the original..."}, {base64: base64, logHistory: Meteor.isClient && JSON.stringify(console.logHistory) || undefined}); // ignore potential errors logging the error here. this is just a "nice to have" information.
                  resolve({base64: "data:" + fileType + ";base64," + base64, resized: false});
                }
              }
            }
          };
          img.src = "data:" + fileType + ";base64," + base64; // trigger load that executes the onload function
        }catch(error){
          reject(error);
        }
      });
    }else{
      return {base64: "data:" + fileType + ";base64," + base64, resized: false};
    }
  },
  compressImage: async function(file, options){ //createThumbnails;
    //{quality: number 0-1, size: String (75x75....200x200)}
    //quality: 0, best compression, worst quality || quality: 1, worst compression, best quality
    //size: WIDTHxHEIGHT, String will be split at "x" and width and height parsed, will be resized as wanted
    const img = await FileTools.loadImageFile(file); //set the img tag source as our new read image data

    const [targetMaxWidth, targetMaxHeight] = options && options.size && options.size.split("x").map(s => parseInt(s)) || [undefined, undefined];
    const {width, height, dataURL} = FileTools.resizeImage(img, file.type, targetMaxWidth, targetMaxHeight, options && options.quality || undefined);

    const sizes = `${width}x${height}`;
    return { //returns modified file and additional informations
      width,
      height,
      sizes, // size is used later for file size
      file: new File([FileTools.dataURItoBlob(dataURL)], sizes + "_" + file.name, { type: file.type })  //we now create a new file out of a dataURL and out of blob
    };
  },
  getIcon: function (url) {
    switch (FileTools.getExtension(url)) {
      case "doc":
      case "docx":
      case "docm":
      case "dot":
      case "dotm":
      case "dotx":
      case "asd":
      case "svd":
      case "wbk":
      case "wll":
        return "far fa-file-word"; break;
      case "log":
      case "msg":
      case "odt":
      case "pages":
      case "rtf":
      case "tex":
      case "txt":
      case "wpd":
      case "wps":
        return "far fa-file-alt"; break;
      case "pps":
      case "ppt":
      case "pptx":
      case "pa":
      case "pip":
      case "pot":
      case "potm":
      case "potx":
      case "ppa":
      case "ppam":
      case "ppsm":
      case "ppsx":
      case "pptm":
        return "far fa-file-powerpoint"
      case "csv":
      case "dat":
      case "ged":
      case "key":
      case "keychain":
      case "sdf":
      case "tar":
      case "tax2014":
      case "tax2015":
      case "vcf":
      case "xml":
        return "far fa-file"; break;
      case "aif":
      case "iff":
      case "m3u":
      case "m4a":
      case "mid":
      case "mp3":
      case "mpa":
      case "wav":
      case "wma":
        return "far fa-file-audio"; break;
      case "3g2":
      case "3gp":
      case "asf":
      case "avi":
      case "flv":
      case "m4v":
      case "mov":
      case "mp4":
      case "mpg":
      case "rm":
      case "srt":
      case "swf":
      case "vob":
      case "wmv":
        return "far fa-file-video"; break;
      case "3dm":
      case "3ds":
      case "max":
      case "obj":
        return "far fa-file"; break;
      case "bmp":
      case "dds":
      case "gif":
      case "jpg":
      case "png":
      case "psd":
      case "pspimage":
      case "tga":
      case "thm":
      case "tif":
      case "tiff":
      case "yuv":
        // return "far fa-file-image"; break;
      case "ai":
      case "eps":
      case "ps":
      case "svg":
      case "vsdx":
        return "far fa-file-image"; break;
      case "indd":
      case "pct":
        return "far fa-file"; break;
      case "xlr":
      case "xls":
      case "xlsx":
      case "xar":
      case "xl":
      case "xla":
      case "xlam":
      case "xlb":
      case "xlc":
      case "xll":
      case "xlm":
      case "xlsb":
      case "xlsm":
      case "xlt":
      case "xltm":
      case "xltx":
      case "xlw":
        return "far fa-file-excel"; break;
      case "accdb":
      case "db":
      case "dbf":
      case "mdb":
      case "pdb":
      case "sql":
        return "far fa-file-alt"; break;
      case "apk":
      case "app":
      case "bat":
      case "cgi":
      case "com":
      case "exe":
      case "gadget":
      case "jar":
      case "wsf":
        return "fas fa-file"; break;
      case "dem":
      case "gam":
      case "nes":
      case "rom":
      case "sav":
        // return "far fa-file"; break;
      case "dwg":
      case "dxf":
        // return "far fa-file"; break;
      case "gpx":
      case "kml":
      case "kmz":
        // return "far fa-file"; break;
      case "crx":
      case "plugin":
        return "far fa-file"; break;
      case "fnt":
      case "fon":
      case "otf":
      case "ttf":
        return "far fa-font"; break;
      case "cab":
      case "cpl":
      case "cur":
      case "deskthemepack":
      case "dll":
      case "dmp":
      case "drv":
      case "icns":
      case "ico":
      case "lnk":
      case "sys":
        return "far fa-file"; break;
      case "cfg":
      case "ini":
      case "prf":
        return "far fa-file-alt"; break;
      case "hqx":
      case "mim":
      case "uue":
        return "far fa-file"; break;
      case "7z":
      case "cbr":
      case "deb":
      case "gz":
      case "pkg":
      case "rar":
      case "rpm":
      case "sitx":
      case "tar.gz":
      case "zip":
      case "zipx":
        // return "far fa-file-archive"; break;
      case "bin":
      case "cue":
      case "dmg":
      case "iso":
      case "mdf":
      case "toast":
      case "vcd":
        return "far fa-file-archive"; break;
      case "c":
      case "class":
      case "cpp":
      case "cs":
      case "dtd":
      case "fla":
      case "h":
      case "java":
      case "lua":
      case "m":
      case "pl":
      case "py":
      case "sh":
      case "sln":
      case "swift":
      case "vb":
      case "vcxproj":
      case "xcodeproj":
      case "json":
      case "css":
      case "asp":
      case "aspx":
      case "cer":
      case "cfm":
      case "csr":
      case "css":
      case "htm":
      case "html":
      case "js":
      case "jsp":
      case "php":
      case "rss":
      case "xhtml":
        return "far fa-file-code"; break;
      case "bak":
      case "tmp":
        return "far fa-file-archive"; break;
      case "crdownload":
      case "ics":
      case "msi":
      case "part":
      case "torrent":
        return "far fa-file-archive"; break;
      case "pdf":
        return "far fa-file-pdf"; break;

      default:
        return "far fa-file"; break;
    }
  },

  // getSignedUrlAsyc: async function(key){
  //   console.log("GET (ASYNC) SIGNED URL FOR", key);
  //   if(key){
  //     return await Meteor.callAsync("getSignedUrl", key);
  //   }
  // }

};


if(Meteor.isClient){
  //_.memoize _.expiringHasher(10)
  FileTools.getSignedUrl = function(key){
    if(key){
      // console.log("GET SIGNED URL FOR", key);
      return ReactiveMethod.call("getSignedUrl", key);
    }
  }

  // client side simulation, async to not force Workspace import
  FileTools.updateFileQuotaUse = async function(callerId, userId, wsId, fileSize){
    SimLog.path({callerId, userId, wsId, fileSize});
    check(wsId, Match.DocumentId);
    check(fileSize, Match.Integer);
    const { Workspaces } = await import('/imports/database/collections/workspaces.js');
    Workspaces.update({_id: wsId},{$inc: { "billing.fileUsage": fileSize}});
  }

}else if(Meteor.isServer){

  FileTools.getSignedUrl = function(key){
    if(key){
      return Meteor.call("getSignedUrl", key);
    }
  }

  import { Workspaces } from '/imports/database/collections/workspaces.js';

  FileTools.updateFileQuotaUse = function(callerId, userId, wsId, fileSize){
    SimLog.path({callerId, userId, wsId, fileSize});
    check(wsId, Match.DocumentId);
    check(fileSize, Match.Integer);
    Workspaces.update({_id: wsId},{$inc: { "billing.fileUsage": fileSize}});
  }
}

export default FileTools;

if(Meteor.isClient){
  Template.registerHelper("FileTools", function(){
    return FileTools;
  });

  // Template.registerHelper('isFileOfType', function(url, extensions){
  //   return FileTools.isFileOfType(url, extensions);
  // });
  //
  // Template.registerHelper('fileName', function(url){
  //   return FileTools.getFileName(url);
  // });
  //
  // Template.registerHelper('fileIcon', function(url){
  //   return FileTools.getIcon(url);
  // });
  //
  // Template.registerHelper('formatFileSize', function(size, options){
  //   return FileTools.formatFileSize(size || 0, options);
  // });
}
