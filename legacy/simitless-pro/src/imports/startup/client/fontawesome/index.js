// import '/node_modules/@fortawesome/fontawesome-pro/css/all.css';
// import './fontawesomePath.css';

var cssId = 'fontawesome5';  // you could encode the css path itself to generate id..
if (!document.getElementById(cssId))
{
    var head  = document.getElementsByTagName('head')[0];
    var link  = document.createElement('link');
    link.id   = cssId;
    link.rel  = 'stylesheet';
    link.type = 'text/css';
    link.href = '//assets.simitless.net/Font-Awesome-Pro/css/all.css';
    link.media = 'all';
    head.appendChild(link);
}
