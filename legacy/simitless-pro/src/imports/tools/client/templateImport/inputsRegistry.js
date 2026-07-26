

export default async function getInputModule(moduleId){
    switch(moduleId){
      case 'inputs.text':               return await import('/imports/data/input/client/objects/inputs/fields/text/text.js');
      case 'inputs.email':              return await import('/imports/data/input/client/objects/inputs/fields/email/email.js');
      case 'inputs.url':                return await import('/imports/data/input/client/objects/inputs/fields/url/url.js');
      case 'inputs.tel':                return await import('/imports/data/input/client/objects/inputs/fields/tel/tel.js');
      case 'inputs.parcel':             return await import('/imports/data/input/client/objects/inputs/fields/parcel/parcel.js');
      case 'inputs.password':           return await import('/imports/data/input/client/objects/inputs/fields/password/password.js');
      case 'inputs.textblock':          return await import('/imports/data/input/client/objects/inputs/fields/textblock/textblock.js');
      case 'inputs.richtext':           return await import('/imports/data/input/client/objects/inputs/fields/richtext/richtext.js');
      case 'inputs.webcontent':         return await import('/imports/data/input/client/objects/inputs/fields/webcontent/webcontent.js');
      case 'inputs.latlng':             return await import('/imports/data/input/client/objects/inputs/fields/latlng/latlng.js');
      case 'inputs.latlngmap':          return await import('/imports/data/input/client/objects/inputs/fields/latlngmap/latlngmap.js');
      case 'inputs.color':              return await import('/imports/data/input/client/objects/inputs/fields/color/color.js');
      case 'inputs.checkbox':           return await import('/imports/data/input/client/objects/inputs/fields/checkbox/checkbox.js');
      case 'inputs.checkicon':          return await import('/imports/data/input/client/objects/inputs/fields/checkicon/checkicon.js');
      case 'inputs.toggle':             return await import('/imports/data/input/client/objects/inputs/fields/toggle/toggle.js');
      case 'inputs.number':             return await import('/imports/data/input/client/objects/inputs/fields/number/number.js');
      case 'inputs.slider':             return await import('/imports/data/input/client/objects/inputs/fields/slider/slider.js');
      case 'inputs.money':              return await import('/imports/data/input/client/objects/inputs/fields/money/money.js');
      case 'inputs.order':              return await import('/imports/data/input/client/objects/inputs/fields/order/order.js');
      case 'inputs.identicode':         return await import('/imports/data/input/client/objects/inputs/fields/identicode/identicode.js');
      case 'inputs.identitext':         return await import('/imports/data/input/client/objects/inputs/fields/identitext/identitext.js');
      case 'inputs.date':               return await import('/imports/data/input/client/objects/inputs/fields/date/date.js');
      case 'inputs.datetime':           return await import('/imports/data/input/client/objects/inputs/fields/datetime/datetime.js');
      case 'inputs.startend':           return await import('/imports/data/input/client/objects/inputs/fields/startend/startend.js');
      case 'inputs.duration':           return await import('/imports/data/input/client/objects/inputs/fields/duration/duration.js');
      case 'inputs.time':               return await import('/imports/data/input/client/objects/inputs/fields/time/time.js');
      case 'inputs.timezone':           return await import('/imports/data/input/client/objects/inputs/fields/timezone/timezone.js');
      case 'inputs.userselect':         return await import('/imports/data/input/client/objects/inputs/fields/userselect/userselect.js');
      case 'inputs.valueselect':        return await import('/imports/data/input/client/objects/inputs/fields/valueselect/valueselect.js');
      case 'inputs.carouselselect':     return await import('/imports/data/input/client/objects/inputs/fields/carouselselect/carouselselect.js');
      case 'inputs.buttonselect':       return await import('/imports/data/input/client/objects/inputs/fields/buttonselect/buttonselect.js');
      case 'inputs.dropdownselect':     return await import('/imports/data/input/client/objects/inputs/fields/dropdownselect/dropdownselect.js');
      case 'inputs.namedselect':        return await import('/imports/data/input/client/objects/inputs/fields/namedselect/namedselect.js');
      case 'inputs.indexselect':        return await import('/imports/data/input/client/objects/inputs/fields/indexselect/indexselect.js');
      case 'inputs.tags':               return await import('/imports/data/input/client/objects/inputs/fields/tags/tags.js');
      case 'inputs.userstags':          return await import('/imports/data/input/client/objects/inputs/fields/userstags/userstags.js');
      case 'inputs.categoriestags':     return await import('/imports/data/input/client/objects/inputs/fields/categoriestags/categoriestags.js');
      case 'inputs.multinamedselect':   return await import('/imports/data/input/client/objects/inputs/fields/multinamedselect/multinamedselect.js');
      case 'inputs.rating':             return await import('/imports/data/input/client/objects/inputs/fields/rating/rating.js');
      case 'inputs.voting':             return await import('/imports/data/input/client/objects/inputs/fields/voting/voting.js');
      case 'inputs.cumulvote':          return await import('/imports/data/input/client/objects/inputs/fields/cumulvote/cumulvote.js');
      case 'inputs.file':               return await import('/imports/data/input/client/objects/inputs/fields/file/file.js');
      case 'inputs.image':              return await import('/imports/data/input/client/objects/inputs/fields/image/image.js');
      case 'inputs.audio':              return await import('/imports/data/input/client/objects/inputs/fields/audio/audio.js');
      case 'inputs.video':              return await import('/imports/data/input/client/objects/inputs/fields/video/video.js');
      case 'inputs.objectselect':       return await import('/imports/data/input/client/objects/inputs/fields/objectselect/objectselect.js');
      case 'inputs.multiselect':        return await import('/imports/data/input/client/objects/inputs/fields/multiselect/multiselect.js');
    }
}
