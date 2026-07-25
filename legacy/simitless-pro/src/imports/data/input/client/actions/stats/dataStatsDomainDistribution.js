import { Locale } from '/imports/locales/';
import './dataStatsDomainDistribution.html';
import './dataStatsDistribution.js';


Template.dataStatsDomainDistribution.helpers({
  dataDomains: (values)=>{
    return values.map((v)=>{
      const parts = v.split(/\.|@/);
      return parts[parts.length-2]+'.'+parts[parts.length-1]
    });
  },
  dataProtocols: (values)=>{
    return values.map((v)=>{
      const parts = v.split('://');
      if(parts.length > 1) return parts[0];
      else return "";
    });
  }
});
