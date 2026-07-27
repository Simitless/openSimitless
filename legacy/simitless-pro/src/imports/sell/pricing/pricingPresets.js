

const presets = {
  byOrgSize: [ // hard coded values based on standard unit for plans defined in stripe.
    {key: "home",     icon: 'fad fa-home',           expUsers: 1,       objectquota: 1000,  filesquota: 10485760,   userquota: 1, frequency: 1, action: 'free', showCard: true},
    {key: "self",     icon: 'fad fa-user-friends',   expUsers: 2,       objectquota: 11000,  filesquota: 10747904000,   userquota: 1, frequency: 3, action: 'start', showCard: true},
    {key: "indep",    icon: 'fad fa-user-chart',     expUsers: 3,       objectquota: 21000,  filesquota: 21485322240,   userquota: 2, frequency: 3, action: 'start' },
    {key: "nonprofit",icon: 'fad fa-users',          expUsers: 5,       objectquota: 31000,  filesquota: 21485322240,   userquota: 2, frequency: 3, action: 'start' },
    {key: "pros",     icon: 'fad fa-people-carry',   expUsers: 6,       objectquota: 41000,  filesquota: 32222740480,   userquota: 3, frequency: 3, action: 'start', showCard: true },
    {key: "micro",    icon: 'fad fa-compass',        expUsers: 10,      objectquota: 51000,  filesquota: 53697576960,   userquota: 5, frequency: 6, action: 'start' },
    {key: "sme",      icon: 'fad fa-location-circle',expUsers: 30,      objectquota: 1001000, filesquota: 289920778240,   userquota: 12, frequency: 6, action: 'start', showCard: true },
    {key: "group",    icon: 'fad fa-building',       expUsers: 100,     objectquota: 10001000,  filesquota: 1073752309760,   userquota: 34, frequency: 12, action: 'start', showCard: true },
    {key: "ngo",      icon: 'fad fa-fist-raised',    expUsers: 250,     objectquota: 10001000,  filesquota: 3382297231360,   userquota: 100, frequency: 12, action: 'start' },
    {key: "big",      icon: 'fad fa-satellite-dish', expUsers: 400,     objectquota: 100001000,  filesquota: 5776741498880,   userquota: 200, frequency: 12, action: 'contact', showCard: true},
    {key: "vbig",     icon: 'fad fa-satellite',      expUsers: 3000,    objectquota: 1000001000,  filesquota: 34391961108480,   userquota: 1000, frequency: 12, action: 'contact'},
    {key: "vvbig",    icon: 'fad fa-eye-evil',       expUsers: 20000,   objectquota: 10000001000,  filesquota: 107374192885760,   userquota: 10000, frequency: 12, action: 'contact'}
  ]
};

export default presets;
