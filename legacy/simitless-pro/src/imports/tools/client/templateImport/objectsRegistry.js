

export default async function getObjectModule(moduleId){
    switch(moduleId){
      case 'object.table':              return await import('/imports/data/input/client/objects/table/table.js');
      case 'object.tableh':             return await import('/imports/data/input/client/objects/tableh/tableh.js');
      case 'object.calendar':           return await import('/imports/data/input/client/objects/calendar/calendar.js');
      case 'object.agenda':             return await import('/imports/data/input/client/objects/agenda/agenda.js');
      case 'object.map':                return await import('/imports/data/input/client/objects/map/map.js');
      case 'object.cards':              return await import('/imports/data/input/client/objects/cards/cards.js');
      case 'object.cardssm':            return await import('/imports/data/input/client/objects/cardssm/cardssm.js');
      case 'object.tree':               return await import('/imports/data/input/client/objects/tree/tree.js');
      case 'object.kanbanlist':         return await import('/imports/data/input/client/objects/kanbanlist/kanbanlist.js');
      case 'object.indexlist':          return await import('/imports/data/input/client/objects/indexlist/indexlist.js');
      case 'object.checklist':          return await import('/imports/data/input/client/objects/checklist/checklist.js');
      case 'object.bulletlist':         return await import('/imports/data/input/client/objects/bulletlist/bulletlist.js');
      case 'object.orderlist':          return await import('/imports/data/input/client/objects/orderlist/orderlist.js');
      case 'object.fullcontent':        return await import('/imports/data/input/client/objects/fullcontent/fullcontent.js');
      case 'object.panel':              return await import('/imports/data/input/client/objects/panel/panel.js');
      case 'object.namedlink':          return await import('/imports/data/input/client/objects/namedlink/namedlink.js');
      case 'object.gallery':            return await import('/imports/data/input/client/objects/gallery/gallery.js');
      case 'object.cardgallery':        return await import('/imports/data/input/client/objects/cardgallery/cardgallery.js');
      case 'object.minicardgallery':    return await import('/imports/data/input/client/objects/minicardgallery/minicardgallery.js');
      case 'object.folder':             return await import('/imports/data/input/client/objects/folder/folder.js');
      case 'object.audiolist':          return await import('/imports/data/input/client/objects/audiolist/audiolist.js');
      case 'object.videolist':          return await import('/imports/data/input/client/objects/videolist/videolist.js');
      case 'object.discussion':         return await import('/imports/data/input/client/objects/discussion/discussion.js');
      case 'object.inputs':             return await import('/imports/data/input/client/objects/inputs/inputs.js');
    }
}
