
console.defaultLog = console.log
console.logHistory = [];
console.lastIndex = 0;
console.maxHistory = 1000;

console.blockedLog = function(...args){
  if(++console.lastIndex > console.maxHistory) console.lastIndex = 0;
  console.logHistory[console.lastIndex] = {date: new Date().toISOString(), arguments: args, stack: new Error().stack};
}

console.enable = function(){
  console.defaultLog("Enable direct console logging.");
  console.defaultLog("Pre-activation Log: ", console.logHistory.length);
  for (let i = 0; i < console.logHistory.length; i++) {
    if(console.logHistory[i])
      console.defaultLog(console.logHistory[i].date, ...console.logHistory[i].arguments);
  }
  console.logHistory = [];
  console.log = console.defaultLog;
  console.log("Direct console logging enabled.");
};
console.disable = function(){
  console.log = console.blockedLog;
  setTimeout(console.clear.bind(console));
  setTimeout(console.defaultLog.bind(console, "Direct console logging disabled."));
  setTimeout(()=>{
    setTimeout(console.clear.bind(console));
    warnmessage();
  },2000);
}

console.log = console.blockedLog;

console.viewHistory = function(){
  for (let i = console.lastIndex+1; i < console.logHistory.length; i++) {
    setTimeout(console.defaultLog.bind(console, ...console.logHistory[i].arguments, console.logHistory[i]));
  }
  for (let i = 0; i <= console.lastIndex; i++) {
    setTimeout(console.defaultLog.bind(console, ...console.logHistory[i].arguments, console.logHistory[i]));
  }
}

const warnmessage = function(){
  setTimeout(console.defaultLog.bind(console, '\n\n\n\n%cWelcome to Simitless', 'color: #feb400; font-size: 35px; font-weight: bold; text-align: center;'));
  setTimeout(console.defaultLog.bind(console, '\n%cUnless you are a developer, don\'t do anything here.', 'color: #907EA4; font-size: 20px; font-weight: bold; text-align: center;'));
  setTimeout(console.defaultLog.bind(console, '\n\nThis console is a browser feature intended for developers. Unless someone from support at Simitless asked you to check this console, you should not mess with this. There is no trick involving the console in Simitless. Nothing here that would give you access to additional features. If someone asked you to go to the console for any reason, they may be trying to steal your account or your data.\n'));
  setTimeout(console.defaultLog.bind(console, `
                                                  *%@@%*
                                        @@@@@@@@@@@@@@@@@@@@@@@@(
                                   /@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
                                @@@@@@@@@@@@@@@@@@@@@@@@@@@@@@.@@@@@@@
                             @@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
                          ,@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
                        @@@@@@@@&&&&&&&&&&&&&&&&&@@@@@@@@@@@@@@@@@@@@@&&@&
                      @@@@@&&&&&&&&&&&&&&&&&&&&&&&&&&&@@@@@@@@@@@@@@&((&@@@
                   &@@@&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&@@@@@@@@@@(%&@@&(
                 @@@@&&&&&&&&&&&&&&&&&&.&&&&&&&&&&&&&&&&&&&&@@@&&%#%(#(&@@@@
              @@@@@&&&&&&&&&&&&&&&&&&.%&&&&&&&&&&&&&&&&&&&%&&&&(%%(%&&&&@@@@
           @@@@@@&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&&%(%&#(#(&@@,
        @@@@&.&@&&&&&&&&&&&&&&&&&&&&&&%%%%%&&&&&&&&&&&&&&&&%//%((&@&&#(%&@@@@
      @@@@@@@@@&&&&&#&&&&&&&&&&&&&%%%%%%,%%%%%%%&&&&&&&&&&//%%%%&&&(&&@@@@@@@
    @@@@@@@@@@@&&&&&&&&&&&&&&&&&%%%%%%%%%%%%%%%%%#*/#%//#%&&//%&%/#&&@@@@@@@@
  &@@@@@@@@@@@&&&&&&&&&&&&&&&&&%%%%%%%%%%%%%%%%(*#%%%%%%&((#%&&##&&@@@@@@@@@@@
 ,@@@@@@@@@@@@&&&&&&&&&&&&,&&&%%%%%%%%%%##**(##*%%%&&&%//#%&&&&&&&&@@@@@@@@@@@
 @@@@@@@@@@@@@&&&&&&&&%&&&&&&&&%%%%%%%%%%#****((*(%&&&%//#&& /%&&&&@@@@@@@@@@@(
 @@@@@@@@@@@@@@&&&&&&&&&&&&&&&&&%%%%%%%%%%%%%%##%%&&%*#%&&#/(%&&&&@@@@@@@@@@@@@
 @@@@@@@@@@@@@@&&&&&&&&&&%/***%&&&%%%%%%*#%%%%%&&&&&&&(%//#%&&&&&&@@@@@@@@@@@@@
  @@@@@@@@@@@@@@&&&&&&&&&%#%&&&&&&&%#****(*/%&&&%#*%&&&&&&&&&&&&&@@@@@@@@@@@@@@#
  @@@@@@@@@@@@@@@&%///%&%////%&&%***##(%%%%%&&(***%&&&&&&&&&&&&@@@@@@@@@@@@@@@@@
   @@@@@@@@@@@@@@&&&&&&&&%%(&&#&&%(***/***(%&&&&&&&&&&&&&&&&&&@@@@@@@@@@@@@@@@@@
   .@@@@@@@@@@@@@&&//&&@&&&&&%////#%&&&##/&&&&&&&&&&&&&&&&&&@@@@@@@.@@@@@@@@@@@
    *@@@@@@@@@@@@@@%////&@&@&/#(///(##///##(%&&&%&&&&&&&&@@@@@@@@@@@@@@@@@@@@@@
      &&&@&#(%&%(((/#%////%%%%///##///%%#//%&&&&&&&&&&@@@@@@@@@@@@@@@@@@@@@@@.
       &&(%&@@@&&&@@@@&&%///(%&@@@&&&&&&&&&&&&&&@@@@@@@@@@@@@@@@@@@@@@@@@@@*
         @@@&%((#&&@@@@@&%(/&&@&&%///&&@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
           (%%%(((#&&%#((((%%///(%&&@@@@@@@@@@@@@@@@&..@@@@@@@@@@@@@@
              &&@@&@&&@%@@(*@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
                  @&&&@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@
                      @@@@@@@@@@@@@@@@@@@.@@@@@@@%
                              \n\n\n\n\n\n\n\n`));

}
// $ simitless-primary:        #feb400; //orange
// $ simitless-secondary:      #350a63; //purple

warnmessage();

// setTimeout(()=>{
import('/imports/router/').then(({ Router })=>{
  if(Router.getQueryParam('c') == 'e'){ // console enable for debug in query param
    console.defaultLog("Debug mode is on from c=e query.");
    console.enable();
  }else{
    import('meteor/meteor').then(({Meteor}) => {
      if(Meteor.isDevelopment){
        console.defaultLog("Developer mode is on.");
        console.enable();
      }
    });
  }
});
// }, 5000);
