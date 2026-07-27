import { Meteor } from 'meteor/meteor';

export const VATrates = { // import { VATrates } from '/imports/tools/VATRates.js';
  // getCountryCode: function(countryName){ // VATrates.getCountryCode
  //   return countryName && _.findKey(VATrates.rates, {name: countryName});
  // },
  getCountryName: function(countryCode){ // VATrates.getCountryName
    return countryCode && VATrates.rates[countryCode] && VATrates.rates[countryCode].name;
  },
  hasVAT: function(countryCode){
    return countryCode && VATrates.rates[countryCode] && VATrates.rates[countryCode].rate > 0;
  },
  getVATRegion: function(countryCode){
    return countryCode && VATrates.rates[countryCode];
  },
  getVATrate: function(countryCode){
    const region = VATrates.getVATRegion(countryCode);
    return region && region.rate || 0;
  },
  getVATthresholdNotMet: function(countryCode){
    const region = VATrates.getVATRegion(countryCode);
    return region && region.thresholdNotMet || false;
  },
  isEUVAT: function(countryCode){
    const region = VATrates.getVATRegion(countryCode);
    return region && !!region.EU_VAT || null;
  },
  getVATCountryFromResidence: function(residence){ // VATrates.getVATCountryFromResidence(residence);
    // residence.geoip || residence.declared || residence.payment || residence.billing || residence.phone
    const zones = _.compact(_.values(_.pick(residence, 'geoip','declared','payment','billing','phone','vat'))) || [];
    // find the most used value
    const [value, count] = _.chain(_.map(zones,(c)=>{ return c.split('-')[0];})).countBy().pairs().max(_.last).value(); //https://stackoverflow.com/questions/18878571/underscore-js-find-the-most-frequently-occurring-value-in-an-array/18878650
    // as required by law, if a value is infered and confirmed by two concordant elements, we can select it.
    // because we have no way to confirm exceptions (geoip not precise enough, etc...), we assume the declared exception is good enough. It could be confirmed by the address but no way yet to do that automatically.
    if(count >= 2){
      // find longest value
      const matchingValues = _.filter(zones, (v)=>{ return v.startsWith(value);});
      if(matchingValues.length > 1){
        // get longest value, to select exceptions if one exists
        return matchingValues.sort(function (a, b) { return b.length - a.length; })[0];
      }else{
        return value;
      }
    }
    else return null;
  },
  getCountries: function(groupCode){
    return _.filter(_.keys(VATrates.rates),(country)=>{ return VATrates.rates[country].group == groupCode; });
  },
  // from http://www.vatlive.com/vat-rates/european-vat-rates/eu-vat-rates/
  // https://github.com/wbond/vat-moss.js/blob/master/vat-moss.js  //tried to use but is outdated in its rates
  // https://quaderno.io/blog/digital-taxes-around-world-know-new-tax-rules/
  // https://www.avalara.com/vatlive/en/global-vat-gst-on-e-services.html
  // http://www.oecd.org/tax/tax-policy/Table-2.A2.1-VAT-GST-Rates-2018-country-notes.pdf

  // also could compare with data from http://jsonvat.com/
  //_.map(/* content from jsonvat.com */.rates, function(item){   var rates= { /* content from rcates*/}; console.log(item.country_code+":"+item.periods[0].rates.standard); if(rates[item.country_code] != item.periods[0].rates.standard) return item.name+", "+item.periods[0].rates.standard+", "+rates[item.country_code]; })
  //TODO set an alert system on that page to monitor changes
  // https://trade.ec.europa.eu/tradehelp/vat-eu-member-states
  rates: {
    // europe
    AT:             { denomination: 'VAT', rate: 20, group: 'EU', name: "Österreich", EU_VAT: 'AT', reverseB2B: true, ready: true},
    'AT-Jungholz':  { denomination: 'VAT', rate: 19, group: 'EU', name: "Österreich - Jungholz", EU_VAT: 'DE', reverseB2B: true, ready: true},
    'AT-Mittelberg':{ denomination: 'VAT', rate: 19, group: 'EU', name: "Österreich - Mittelberg", EU_VAT: 'DE', reverseB2B: true, ready: true},
    BE:             { denomination: 'VAT', rate: 21, group: 'EU', name: "Belgique | België | Belgien", EU_VAT: 'BE', reverseB2B: true, ready: true},
    BG:             { denomination: 'VAT', rate: 20, group: 'EU', name: "България | Bǎlgariya", EU_VAT: 'BG', reverseB2B: true, ready: true},
    CY:             { denomination: 'VAT', rate: 19, group: 'EU', name: "Δημοκρατία | Cyprus", EU_VAT: "CY", reverseB2B: true, ready: true},
    CZ:             { denomination: 'VAT', rate: 21, group: 'EU', name: "Česká republika | Czech Republic", EU_VAT: 'CZ', reverseB2B: true, ready: true},
    DE:             { denomination: 'VAT', rate: 19, group: 'EU', name: "Deutschland", EU_VAT: 'DE', reverseB2B: true, ready: true},
    'DE-Busingen':  { denomination: 'VAT', rate: 0, group: 'EU', name: "Deutschland - Büsingen am Hochrhein", EU_VAT: 'DE', reverseB2B: true, ready: true},
    'DE-Heligoland':{ denomination: 'VAT', rate: 0, group: 'EU', name: "Deutschland - Heligoland", EU_VAT: 'DE', reverseB2B: true, ready: true},
    DK:             { denomination: 'VAT', rate: 25, group: 'EU', name: "Danmark", EU_VAT: 'DK', reverseB2B: true, ready: true},
    'DK-Greenland': { denomination: 'VAT', rate: 0, group: 'EU', name: "Danmark - Grønland | Kalaallit Nunaat", EU_VAT: 'DK', reverseB2B: true, ready: true},
    'DK-Faroe':     { denomination: 'VAT', rate: 0, group: 'EU', name: "Danmark - Færøerne | Føroyar", EU_VAT: 'DK', reverseB2B: true, ready: true},
    EE:             { denomination: 'VAT', rate: 20, group: 'EU', name: "Eesti", EU_VAT: 'EE', reverseB2B: true, ready: true},
    ES:             { denomination: 'VAT', rate: 21, group: 'EU', name: "España", EU_VAT: 'ES', reverseB2B: true, ready: true},
    'ES-Canarias':  { denomination: 'VAT', rate: 20, group: 'EU', name: "España - Islas Canarias", EU_VAT: 'ES', reverseB2B: true, ready: true},
    'ES-Ceuta':     { denomination: 'VAT', rate: 0, group: 'EU', name: "España - Ceuta | Sebta | سبتة", reverseB2B: true, ready: true},
    'ES-Melilla':   { denomination: 'VAT', rate: 0, group: 'EU', name: "España - Melilla | Mlilt", reverseB2B: true, ready: true},
    FI:             { denomination: 'VAT', rate: 24, group: 'EU', name: "Suomi | Finland", EU_VAT: 'FI', reverseB2B: true, ready: true},
    'FI-Aland':     { denomination: 'VAT', rate: 0, group: 'EU', name: "Suomi | Finland - Åland | Ahvenanmaa", EU_VAT: 'FI', reverseB2B: true, ready: true},
    FR:             { denomination: 'TVA', rate: 20, group: 'EU', name: "France", EU_VAT: 'FR', reverseB2B: true, ready: true},
    'FR-Guadalupe': { denomination: 'VAT', rate: 0, group: 'EU', name: "France - Guadeloupe", EU_VAT: 'FR', reverseB2B: true, ready: true},
    'FR-Guyana':    { denomination: 'VAT', rate: 0, group: 'EU', name: "France - Guyane", EU_VAT: 'FR', reverseB2B: true, ready: true},
    'FR-Martinique':{ denomination: 'VAT', rate: 0, group: 'EU', name: "France - Martinique", EU_VAT: 'FR', reverseB2B: true, ready: true},
    'FR-Reunion':   { denomination: 'VAT', rate: 0, group: 'EU', name: "France - Reunion", EU_VAT: 'FR', reverseB2B: true, ready: true},
    'FR-Mayotte':   { denomination: 'VAT', rate: 0, group: 'EU', name: "France - Mayotte", EU_VAT: 'FR', reverseB2B: true, ready: true},
    'MC':           { denomination: 'VAT', rate: 20, group: 'EU', name: "Monaco", EU_VAT: 'FR', reverseB2B: true, ready: true}, // treated as FR VAT
    GB:             { denomination: 'VAT', rate: 20, group: 'EU', name: "United Kingdom", EU_VAT: 'GB', reverseB2B: true, ready: true},
    'GB-Channel':   { denomination: 'VAT', rate: 0, group: 'EU', name: "United Kingdom - Channel Islands", EU_VAT: 'GB', reverseB2B: true, ready: true},
    'GB-Gibraltar': { denomination: 'VAT', rate: 0, group: 'EU', name: "United Kingdom - Gibraltar", EU_VAT: 'GB', reverseB2B: true, ready: true},
    'GB-Akrotiri':  { denomination: 'VAT', rate: 19, group: 'EU', name: "United Kingdom - Akrotiri | Ακρωτηρίου", EU_VAT: 'GB', reverseB2B: true, ready: true},
    'GB-Dhekelia':  { denomination: 'VAT', rate: 19, group: 'EU', name: "United Kingdom - Dhekelia | Δεκέλιας", EU_VAT: 'GB', reverseB2B: true, ready: true},
    'IM':           { denomination: 'VAT', rate: 20, group: 'EU', name: "Mannin, Ellan Vannin | Isle of Man", EU_VAT: 'UK', reverseB2B: true, ready: true}, // treated as UK VAT
    GR:             { denomination: 'VAT', rate: 24, group: 'EU', name: "Ελλάς"/*Greece*/, EU_VAT: 'GR', reverseB2B: true, ready: true},
    'GR-Athos':     { denomination: 'VAT', rate: 0, group: 'EU', name: "Ελλάς - ΆγιοΌρος" /*(Mount Athos)*/, EU_VAT: 'GR', reverseB2B: true, ready: true},
    HR:             { denomination: 'VAT', rate: 25, group: 'EU', name: "Hrvatska" /*Croatia*/, EU_VAT: 'HR', reverseB2B: true, ready: true},
    HU:             { denomination: 'VAT', rate: 27, group: 'EU', name: "Magyarország" /*Hungary*/, EU_VAT: 'HU', reverseB2B: true, ready: true},
    IE:             { denomination: 'VAT', rate: 23, group: 'EU', name: "Éire | Airlann | Ireland", EU_VAT: 'IE', reverseB2B: true, ready: true},
    IT:             { denomination: 'VAT', rate: 22, group: 'EU', name: "Italia", EU_VAT: 'IT', reverseB2B: true, ready: true},
    'IT-Campione':  { denomination: 'VAT', rate: 0, group: 'EU', name: "Italia - Campiùn | ", EU_VAT: 'IT', reverseB2B: true, ready: true},
    'IT-Livigno':   { denomination: 'VAT', rate: 0, group: 'EU', name: "Italia - Livigno | Livígn | Luwin", EU_VAT: 'IT', reverseB2B: true, ready: true},
    'IT-Lugano':    { denomination: 'VAT', rate: 0, group: 'EU', name: "Italia - Lago di Lugano | Ceresio", EU_VAT: 'IT', reverseB2B: true, ready: true},
    LT:             { denomination: 'VAT', rate: 21, group: 'EU', name: "Lietuva" /*Lithuania*/, EU_VAT: 'LT', reverseB2B: true, ready: true},
    LU:             { denomination: 'VAT', rate: 17, group: 'EU', name: "Lëtzebuerg | Luxembourg | Luxemburg", EU_VAT: 'LU', reverseB2B: true, ready: true},
    LV:             { denomination: 'VAT', rate: 21, group: 'EU', name: "Latvija" /*Latvia*/, EU_VAT: 'LV', reverseB2B: true, ready: true},
    MT:             { denomination: 'VAT', rate: 18, group: 'EU', name: "Malta", EU_VAT: 'MT', reverseB2B: true, ready: true},
    NL:             { denomination: 'VAT', rate: 21, group: 'EU', name: "Nederland", EU_VAT: 'NL', reverseB2B: true, ready: true},
    PL:             { denomination: 'VAT', rate: 23, group: 'EU', name: "Polska", EU_VAT: 'PL', reverseB2B: true, ready: true},
    PT:             { denomination: 'VAT', rate: 23, group: 'EU', name: "Portugal", EU_VAT: 'PT', reverseB2B: true, ready: true},
    'PT-20':        { denomination: 'VAT', rate: 18, group: 'EU', name: "Portugal - Açores", EU_VAT: 'PT', reverseB2B: false, ready: true}, // https://www.tmf-group.com/en/services/companies/accounting-tax/vat/country-profile/portugal/
    'PT-30':        { denomination: 'VAT', rate: 22, group: 'EU', name: "Portugal - Madeira", EU_VAT: 'PT', reverseB2B: false, ready: true},
    RO:             { denomination: 'VAT', rate: 19, group: 'EU', name: "România", EU_VAT: 'RO', reverseB2B: true, ready: true},
    SE:             { denomination: 'VAT', rate: 25, group: 'EU', name: "Sverige", EU_VAT: 'SE', reverseB2B: true, ready: true},
    SI:             { denomination: 'VAT', rate: 22, group: 'EU', name: "Slovenija", EU_VAT: 'SI', reverseB2B: true, ready: true},
    SK:             { denomination: 'VAT', rate: 20, group: 'EU', name: "Slovensko", EU_VAT: 'SK', reverseB2B: true, ready: true},

    // non-EU Europe
    AM: { denomination: 'VAT', rate: 20, group: 'EP', name: "Hayastan | Հայաստան" /*Armenia*/, reverseB2B: true, thresholdNotMet: true, ready: false}, // AMD 15million http://www.investinarmenia.am/en/value-added-tax
    AL: { denomination: 'VAT', rate: 20, group: 'EP', name: "Shqipëri" /*Albania*/, reverseB2B: true, ready: false},
    BY: { denomination: 'VAT', rate: 20, group: 'EP', name: "Беларусь" /*Belarus*/, reverseB2B: false, ready: false},
    IS: { denomination: 'VAT', rate: 24, group: 'EP', name: "Ísland" /*Iceland*/, reverseB2B: true, thresholdNotMet: true, ready: false}, // 2 000 000 ISK threshold
    RS: { denomination: 'VAT', rate: 20, group: 'EP', name: "Србија | Srbija" /*Serbia*/, reverseB2B: true, ready: false},
    CH: { denomination: 'VAT', rate: 7.7, group: 'EP', name: "C. Helvetica | Schweiz E. | C. Suisse" /*Switzerland C. Svizzera | C. Svizra*/, reverseB2B: true, thresholdNotMet: true, ready: false}, // CHF 100,000 on global income
    NO: { denomination: 'VAT', rate: 25, group: 'EP', name: "Norge | Noreg | Norga | Nöörje | Vuodna" /*Norway*/, reverseB2B: true, thresholdNotMet: true, ready: false}, //50 000 NOK threshold/year
    RU: { denomination: 'VAT', rate: 20, group: 'EP', name: "Росси́я" /*Russia*/, reverseB2B: false, ready: false},

    // Asia
    BD: { denomination: 'VAT', rate: 15, group: 'AS', name: "বাংলাদেশ" /*Bangladesh*/, reverseB2B: true, thresholdNotMet: true, ready: false}, //30 millions BDT threshold
    CN: { denomination: 'VAT', rate: 17, group: 'AS', name: "中华人民共和国" /*China*/, thresholdNotMet: true, precisionNeeded: true, ready: false}, //RMB 2,000 per transaction / 255EUR / transactions
    IN: { denomination: 'GST', rate: 16, group: 'AS', name: "Bhārat Gaṇarājya" /*India*/, reverseB2B: false, thresholdNotMet: true, ready: false}, // INR 2 million
    ID: { denomination: 'GST', rate: 10, group: 'AS', name: "Indonesia", reverseB2B: true, ready: false},
    JP: { denomination: 'CT', rate: 10, group: 'AS', name: "日本" /*Japan*/, reverseB2B: true, thresholdNotMet: true, ready: false}, // JPY 10 millions threshold
    MY: { denomination: 'Sales Tax', rate: 6, group: 'AS', name: "Melayu | Malaysia", thresholdNotMet: true, ready: false}, // RM500,000
    KR: { denomination: 'VAT', rate: 10, group: 'AS', name: "대한민국 | 한국 | Hanguk | 남한 | Namhan" /*South Korea*/, reverseB2B: true, ready: false},
    SG: { denomination: 'GST', rate: 7, group: 'AS', name: "Singapura" /*Singapore*/, thresholdNotMet: true, ready: false}, //100 000 S$
    TW: { denomination: 'VAT', rate: 5, group: 'AS', name: "大員, 中華民國" /*Taiwan, Province of China*/, reverseB2B: false, thresholdNotMet: true, ready: false}, // NTD480,000
    TH: { denomination: 'VAT', rate: 0, group: 'AS', name: "ราชอาณาจักรไทย" /*Thailand*/, ready: true},

    //  Oceania
    AU: { denomination: 'ABN', rate: 10, group: 'OC', name: "Australia", reverseB2B: false, thresholdNotMet: true, ready: false}, //75 000$ threshold
    NZ: { denomination: 'GST', rate: 15, group: 'OC', name: "New Zealand | Aotearoa", reverseB2B: false, thresholdNotMet: true, ready: false}, //  NZD $60 000  threshold

    // Central - South America
    AR: { denomination: 'VAT', rate: 20, group: 'SA', name: "Argentina", reverseB2B: true, ready: false},
    BR: { denomination: 'IPI', rate: 2,  group: 'SA', name: "Brasil", reverseB2B: true, ready: false},
    CO: { denomination: 'VAT', rate: 19, group: 'SA', name: "Colombia", reverseB2B: true, ready: false},
    CL: { denomination: 'VAT', rate: 19, group: 'SA', name: "Chile", reverseB2B: true, ready: false},
    MX: { denomination: 'VAT', rate: 16, group: 'SA', name: "Mexico | Mēxihco", reverseB2B: false, ready: false}, //April 2020
    UY: { denomination: 'VAT', rate: 22, group: 'SA', name: "Uruguay", reverseB2B: true, ready: false},

    // Africa
    AO: { denomination: 'VAT', rate: 14, group: 'AF', name: "Angola", reverseB2B: true, ready: false},
    EG: { denomination: 'GST', rate: 10, group: 'AF', name: "مَصر | مِصر | Ⲭⲏⲙⲓ Khēmi" /*Egypt*/, reverseB2B: true, ready: false},
    GH: { denomination: 'VAT', rate: 15, group: 'AF', name: "Ghana", reverseB2B: true, thresholdNotMet: true, ready: false},  // GHS 200,000
    KE: { denomination: 'Sales tax', rate: 16, group: 'AF', name: "Kenya", reverseB2B: true, thresholdNotMet: true, ready: false},  // KES 5 million
    NG: { denomination: 'VAT', rate: 5, group: 'AF', name: "Nijeriya | Naìjíríyà | Nàìjíríà | Nigeria", reverseB2B: true, ready: false},
    ZA: { denomination: 'VAT', rate: 15, group: 'AF', name: "South Africa | Suid-Afrika", reverseB2B: false, thresholdNotMet: true, ready: false}, // ZAR 1000,000 threshold
    TZ: { denomination: 'VAT', rate: 18, group: 'AF', name: "Tanzania", reverseB2B: true, thresholdNotMet: true, ready: false},  // TZS 40 million

    //Middle East
    TR: { denomination: 'KDV', rate: 18, group: 'ME', name: "Türkiye", reverseB2B: true, ready: false},
    IL: { denomination: 'VAT', rate: 0, group: 'ME', name: "ישראל | إسرائيل" /*Israel*/, ready: false},

    // Gulf Cooperation Council
    BH: { denomination: 'VAT', rate: 5, group: 'GC', name: "البحرين‎" /*Bahrain*/, reverseB2B: true, thresholdNotMet: true, ready: false},
    SA: { denomination: 'VAT', rate: 5, group: 'GC', name: "لعربية السعودية" /*Saudi Arabia*/, reverseB2B: true, thresholdNotMet: true, ready: false}, // https://www.zoho.com/sa/books/vat/guides/reverse-charge-ksa.html // 375,000 SAR threshold
    AE: { denomination: 'VAT', rate: 5, group: 'GC', name: "الإمارات العربية المتحدة‎" /*United Arab Emirates*/, reverseB2B: true, thresholdNotMet: true, ready: false}, // AED 375,000
    KW: { denomination: 'VAT', rate: 5, group: 'GC', name: "الكويت" /*Kuwait*/, reverseB2B: true, thresholdNotMet: true, ready: false},
    OM: { denomination: 'VAT', rate: 5, group: 'GC', name: "عمان" /*Oman*/, reverseB2B: true, thresholdNotMet: true, ready: false},
    QA: { denomination: 'VAT', rate: 5, group: 'GC', name: "قطر" /*Qatar*/, reverseB2B: true, thresholdNotMet: true, ready: false},

    // North America
    // Canada http://www.calculconversion.com/sales-tax-calculator-hst-gst.html

    // Alberta 0 5
    // British Columbia BC 7 12
    // Manitoba 7 13
    // New Brunswick 10 15
    // Newfoundland and Labrador 10 15
    // Northwest Territories 0 5
    // Nova Scotia 10 15
    // Nunavut 0 5
    // Ontario 8 13
    // Prince Edward Island PEI 10 15
    'CA-QC': { denomination: 'GST+QST', rate: 14.975 /*9.975 + 5*/, group: 'NA', name: "Canada - Québec", reverseB2B: true, thresholdNotMet: true, ready: false}, // 30 000$ threshold in quebec
    'CA-SK': { denomination: 'GST+PST ', rate: 11 /*6 + 5*/, group: 'NA', name: "Canada - 	Saskatchewan", reverseB2B: true, ready: false},
    // Yukon 0 5
    CA: { denomination: 'GST/HST ', rate: 5, group: 'NA', name: "Canada - other jurisdiction", precisionNeeded: true, ready: false}, // 30 000$ threshold

    //USA
    // https://www.salestaxinstitute.com/resources/economic-nexus-state-guide
    // https://www.salestaxinstitute.com/resources/rates
    'US-AL': { denomination: 'Sales Tax', rate: 4, group: 'NA', name: "United States - Alabama", reverseB2B: false, thresholdNotMet: true, ready: false}, //250 000$
    'US-AK': { denomination: 'Sales Tax', rate: 0, group: 'NA', name: "United States - Alaska", ready: true}, //  $100,000 and 100 transactions, need to contact in person it seems...
    'US-AZ': { denomination: 'Sales Tax', rate: 5.6, group: 'NA', name: "United States - Arizona", reverseB2B: false, thresholdNotMet: true, ready: false}, //$200,000 in 2019; $150,000 in 2020; and $100,000 in 2021 and thereafter
    'US-AR': { denomination: 'Sales Tax', rate: 6.5, group: 'NA', name: "United States - Arkansas", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000 or 200 or more separate transactions
    'US-CA': { denomination: 'Sales Tax', rate: 7.25, group: 'NA', name: "United States - California", reverseB2B: false, thresholdNotMet: true, ready: false}, //$500,000
    'US-CO': { denomination: 'Sales Tax', rate: 2.9, group: 'NA', name: "United States - Colorado", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000
    'US-CT': { denomination: 'Sales Tax', rate: 6.35, group: 'NA', name: "United States - Connecticut", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000 and 200 transactions
    'US-DE': { denomination: 'Sales Tax', rate: 0, group: 'NA', name: "United States - Delaware", ready: true},
    'US-DC': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - District of Columbia", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate retail sales
    'US-FL': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Florida", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-GA': { denomination: 'Sales Tax', rate: 4, group: 'NA', name: "United States - Georgia", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000 or 200 or more sales
    'US-HI': { denomination: 'Sales Tax', rate: 4, group: 'NA', name: "United States - Hawaii", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000 or more or 200 or more separate transactions
    'US-ID': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Idaho", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 in annual sales for economic nexus
    'US-IL': { denomination: 'Sales Tax', rate: 6.25, group: 'NA', name: "United States - Illinois", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or more or 200 or more separate transactions
    'US-IN': { denomination: 'Sales Tax', rate: 7, group: 'NA', name: "United States - Indiana", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-IA': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Iowa", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 – July 1, 2019
    'US-KS': { denomination: 'Sales Tax', rate: 6.5, group: 'NA', name: "United States - Kansas", reverseB2B: false, thresholdNotMet: false, ready: false}, //No thresholds
    'US-KY': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Kentucky", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-LA': { denomination: 'Sales Tax', rate: 4.45, group: 'NA', name: "United States - Louisiana", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-ME': { denomination: 'Sales Tax', rate: 5.5, group: 'NA', name: "United States - Maine", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-MD': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Maryland", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-MA': { denomination: 'Sales Tax', rate: 6.25, group: 'NA', name: "United States - Massachussetts", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000
    'US-MI': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Michigan", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-MN': { denomination: 'Sales Tax', rate: 6.875, group: 'NA', name: "United States - Minnesota", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more  retail sales
    'US-MS': { denomination: 'Sales Tax', rate: 7, group: 'NA', name: "United States - Mississippi", reverseB2B: false, thresholdNotMet: true, ready: false}, // More than $250,000
    'US-MO': { denomination: 'Sales Tax', rate: 4.225, group: 'NA', name: "United States - Missouri", reverseB2B: false, thresholdNotMet: true, ready: false}, // Proposed $100,000 or 200 or more separate transactions
    'US-MT': { denomination: 'Sales Tax', rate: 0, group: 'NA', name: "United States - Montana", ready: true}, // NO economical nexus
    'US-NE': { denomination: 'Sales Tax', rate: 5.5, group: 'NA', name: "United States - Nebraska", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-NV': { denomination: 'Sales Tax', rate: 6.85, group: 'NA', name: "United States - Nevada", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-NH': { denomination: 'Sales Tax', rate: 0, group: 'NA', name: "United States - New Hampshire", ready: true},
    'US-NJ': { denomination: 'Sales Tax', rate: 6.625, group: 'NA', name: "United States - New Jersey", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-NM': { denomination: 'Sales Tax', rate: 5.125, group: 'NA', name: "United States - New Mexico", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000
    'US-NY': { denomination: 'Sales Tax', rate: 4, group: 'NA', name: "United States - New York", reverseB2B: false, thresholdNotMet: true, ready: false}, // $500,000 in sales of tangible personal property and more than 100 sales
    'US-NC': { denomination: 'Sales Tax', rate: 4.75, group: 'NA', name: "United States - North Carolina", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-ND': { denomination: 'Sales Tax', rate: 5, group: 'NA', name: "United States - North Dakota", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000
    'US-OH': { denomination: 'Sales Tax', rate: 5.75, group: 'NA', name: "United States - Ohio", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-OK': { denomination: 'Sales Tax', rate: 4.5, group: 'NA', name: "United States - Oklahoma", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 in aggregate sales of TPP
    'US-OR': { denomination: 'Sales Tax', rate: 0, group: 'NA', name: "United States - Oregon", ready: true}, // NO economical nexus
    'US-PA': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Pennsylvania", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000
    'US-PR': { denomination: 'Sales Tax', rate: 11.5, group: 'NA' , name: "United States - Puerto Rico", reverseB2B: false, ready: false}, // no explicit nexus in term of value, just having a remote link is enough (such as advertising there...)
    'US-RI': { denomination: 'Sales Tax', rate: 7, group: 'NA', name: "United States - Rhode Island", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-SC': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - South Carolina", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000
    'US-SD': { denomination: 'Sales Tax', rate: 4.5, group: 'NA', name: "United States - South Dakota", reverseB2B: false, thresholdNotMet: true, ready: false}, //$100,000 or 200 or more separate transactions
    'US-TN': { denomination: 'Sales Tax', rate: 7, group: 'NA', name: "United States - Tennessee", reverseB2B: false, thresholdNotMet: true, ready: false}, // $500,000
    'US-TX': { denomination: 'Sales Tax', rate: 6.25, group: 'NA', name: "United States - Texas", reverseB2B: false, thresholdNotMet: true, ready: false}, // $500,000
    'US-UT': { denomination: 'Sales Tax', rate: 4.85, group: 'NA', name: "United States - Utah", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-VT': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - Vermont", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-VA': { denomination: 'Sales Tax', rate: 4.3, group: 'NA', name: "United States - Virginia", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-WA': { denomination: 'Sales Tax', rate: 6.5, group: 'NA', name: "United States - Washington", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 in annual gross retail sales
    'US-WV': { denomination: 'Sales Tax', rate: 6, group: 'NA', name: "United States - West Virginia", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    'US-WI': { denomination: 'Sales Tax', rate: 5, group: 'NA', name: "United States - Wisconsin", reverseB2B: false, thresholdNotMet: true, ready: false}, //	$100,000 or 200 or more separate transactions
    'US-WY': { denomination: 'Sales Tax', rate: 4, group: 'NA', name: "United States - Wyoming", reverseB2B: false, thresholdNotMet: true, ready: false}, // $100,000 or 200 or more separate transactions
    US: { denomination: 'Sales Tax', rate: 0, group: 'NA', name: "United States - other jurisdiction", reverseB2B: false, thresholdNotMet: true, precisionNeeded: true, ready: false},

    'other': {denomination: 'Sales Tax', rate: 0, name: "Other country", precisionNeeded: true, ready: true},
  },
  groups: ['AF','AS','EU','EP','ME','GC','OC','SA','NA']
}


if(Meteor.isClient){
  import { Template } from 'meteor/templating';
  Template.registerHelper("VATrates", VATrates);
}
