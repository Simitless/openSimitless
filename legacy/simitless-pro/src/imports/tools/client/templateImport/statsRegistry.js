

export default async function getStatsModule(moduleId){
    switch(moduleId){
      case 'stats':                     module = await import('/imports/data/input/client/actions/dataStats.js'); break;
      case 'stats.text':                module = await import('/imports/data/input/client/actions/stats/dataStatsText.js'); break;
      case 'stats.html':                module = await import('/imports/data/input/client/actions/stats/dataStatsHtml.js'); break;
      case 'stats.average':             module = await import('/imports/data/input/client/actions/stats/dataStatsAverage.js'); break;
      case 'stats.range':               module = await import('/imports/data/input/client/actions/stats/dataStatsRange.js'); break;
      case 'stats.deviation':           module = await import('/imports/data/input/client/actions/stats/dataStatsDeviation.js'); break;
      case 'stats.distrib':             module = await import('/imports/data/input/client/actions/stats/dataStatsDistribution.js'); break;
      case 'stats.domainDistrib':       module = await import('/imports/data/input/client/actions/stats/dataStatsDomainDistribution.js'); break;
      case 'stats.gps':                 module = await import('/imports/data/input/client/actions/stats/dataStatsGPS.js'); break;
      case 'stats.color':               module = await import('/imports/data/input/client/actions/stats/dataStatsColor.js'); break;
      case 'stats.date':                module = await import('/imports/data/input/client/actions/stats/dataStatsDate.js'); break;
      case 'stats.duration':            module = await import('/imports/data/input/client/actions/stats/dataStatsDuration.js'); break;
      case 'stats.timeDistrib':         module = await import('/imports/data/input/client/actions/stats/dataStatsTimeDistribution.js'); break;
      case 'stats.file':                module = await import('/imports/data/input/client/actions/stats/dataStatsFile.js'); break;
      case 'stats.array':               module = await import('/imports/data/input/client/actions/stats/dataStatsArray.js'); break;
    }
}
