

export default async function getTemplateModule(moduleId){
    switch(moduleId){
      // case 'template.dataedit':         await import('/imports/data/input/client/templates/dataEdit.js'); break;
      case 'template.data':                 module = await import('/imports/data/input/client/data.js'); break;
      case 'template.barcode':              module = await import('/imports/tools/barcode/client/barcode.js'); break;
      case 'template.userBilling':          module = await import('/imports/user/client/billing/userBilling.js'); break;
      case 'template.templatePublish':      module = await import('/imports/workspace/models/client/templatePublish.js'); break;
      case 'template.templateQuota':        module = await import('/imports/workspace/models/client/templateQuota.js'); break;
      case 'template.editDrawer':           module = await import('/imports/app/client/edition/editDrawer.js'); break;
      case 'template.perspectiveDrawer':    module = await import('/imports/data/perspective/client/perspectiveDrawer.js'); break;
      case 'template.workspaceEditDrawer':  module = await import('/imports/workspace/client/workspaceEditDrawer.js'); break;
      case 'template.workflowEditLoader':   module = await import('/imports/workflows/client/edit/workflowEdit.html'); break;
      case 'template.valueHistory':         module = await import('/imports/tools/history/client/valueHistory.js'); break;
      case 'template.productList':          module = await import('/imports/sell/product/client/productList.js'); break;
      case 'template.infoCollectBot':       module = await import('/imports/tools/infoCollectionBot/client/infoCollectBot.js'); break;
      case 'template.headerContent':        module = await import('/imports/components/client/headerContent.js'); break;
      case 'template.displayValueLoader':   module = await import('/imports/data/input/client/templates/displayValueLoader.js'); break;
      case 'template.listType':             module = await import('/imports/data/input/client/templates/listType.js'); break;

      case 'template.appTypeTransformModels': module = await import('/imports/data/transform/client/appTypeTransformModels.js'); break;
      case 'template.editTransformModelRich': module = await import('/imports/data/transform/client/editTransformModelRich.js'); break;
      case 'template.listPrintModels':        module = await import('/imports/data/input/client/templates/listPrintModels.js'); break;
      case 'template.listPdfModels':          module = await import('/imports/data/input/client/templates/listPdfModels.js'); break;
      case 'template.listExportModels':       module = await import('/imports/data/input/client/templates/listExportModels.js'); break;
      case 'template.directAccess':           module = await import('/imports/data/input/client/templates/directAccess.js'); break;
      case 'template.templatePricing':        module = await import('/imports/sell/pricing/client/templatePricing.js'); break;
      case 'template.templateSimulation':     module = await import('/imports/sell/pricing/client/templateSimulation.js'); break;
      case 'template.modelPreview':           module = await import('/imports/components/client/modelPreview.js'); break;
      case 'template.appColors':              module = await import('/imports/components/client/appColors.js'); break;
    }
}
