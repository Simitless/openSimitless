

export default async function getViewModule(moduleId){
    switch(moduleId){
      case 'view.dashMainView':         module = await import('/imports/app/client/views/dashMainView.js'); break;
      case 'view.dataMainView':         module = await import('/imports/app/client/views/dataMainView.js'); break;
      case 'view.typeMainView':         module = await import('/imports/app/client/views/typeMainView.js'); break;
      case 'view.listsInBoxes':         module = await import('/imports/app/client/views/listsInBoxes.js'); break;
      case 'view.mobileView':           module = await import('/imports/app/client/views/mobileView.js'); break;
      case 'view.puzzleView':           module = await import('/imports/app/client/views/puzzleView.js'); break;
      case 'view.tabView':              module = await import('/imports/app/client/views/tabView.js'); break;
      case 'view.accordionView':        module = await import('/imports/app/client/views/accordionView.js'); break;
      case 'view.buttonsView':          module = await import('/imports/app/client/views/buttonsView.js'); break;
      case 'view.sunView':              module = await import('/imports/app/client/views/sunView.js'); break;
    }
}
