

// list i18n files in windows:  dir *.i18n.json /b /s /a-d
// search in windows to upload to oneskyapp: *en.i18n.json
export default async function importLanguage(moduleId){
  //console.log("LOAD LANGUAGE FROM REGISTRY", moduleId);
  switch(moduleId){
    case 'main.en':           return await import('/imports/locales/i18n/main.i18n.json');
    case 'main.en-EU':
    case 'main.en-GB':        return await import('/imports/locales/i18n/en-GB.main.i18n.json');
    case 'main.fr':           return await import('/imports/locales/i18n/fr.main.i18n.json');

    case 'licences.en':
    case 'licences.en-EU':
    case 'licences.en-GB':    return await import('/imports/app/licence/i18n/licences.i18n.json');
    case 'licences.fr':       return await import('/imports/app/licence/i18n/fr.licences.i18n.json');

    case 'dash.en':
    case 'dash.en-EU':
    case 'dash.en-GB':        return await import('/imports/data/dash/i18n/dash.i18n.json');
    case 'dash.fr':           return await import('/imports/data/dash/i18n/fr.dash.i18n.json');

    case 'graph.en':          return await import('/imports/data/graph/i18n/graph.i18n.json');
    case 'graph.en-EU':
    case 'graph.en-GB':       return await import('/imports/data/graph/i18n/en-GB.graph.i18n.json');
    case 'graph.fr':          return await import('/imports/data/graph/i18n/fr.graph.i18n.json');

    case 'import.en':
    case 'import.en-EU':
    case 'import.en-GB':      return await import('/imports/data/import/i18n/import.i18n.json');
    case 'import.fr':         return await import('/imports/data/import/i18n/fr.import.i18n.json');

    case 'emails.en':
    case 'emails.en-EU':
    case 'emails.en-GB':      return await import('/imports/emails/server/emails.i18n.json');
    case 'emails.fr':         return await import('/imports/emails/server/fr.emails.i18n.json');

    case 'workflow.en':       return await import('/imports/workflows/i18n/workflow.i18n.json');
    case 'workflow.en-EU':
    case 'workflow.en-GB':    return await import('/imports/workflows/i18n/en-GB.workflow.i18n.json');
    case 'workflow.fr':       return await import('/imports/workflows/i18n/fr.workflow.i18n.json');

    case 'workspace.en':
    case 'workspace.en-EU':
    case 'workspace.en-GB':   return await import('/imports/workspace/i18n/workspace.i18n.json');
    case 'workspace.fr':      return await import('/imports/workspace/i18n/fr.workspace.i18n.json');

    case 'formula.en':          return await import('/imports/data/calculation/i18n/formula.i18n.json');
    case 'formula.en-EU':
    case 'formula.en-GB':       return await import('/imports/data/calculation/i18n/en-GB.formula.i18n.json');
    case 'formula.fr':          return await import('/imports/data/calculation/i18n/fr.formula.i18n.json');

    case 'stats.en':
    case 'stats.en-EU':
    case 'stats.en-GB':       return await import('/imports/data/input/i18n/stats.i18n.json');
    case 'stats.fr':          return await import('/imports/data/input/i18n/fr.stats.i18n.json');

    default: throw new Meteor.Error("Unknown language module, cannot import.", {moduleId});
  }
}
