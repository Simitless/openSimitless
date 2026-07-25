import Snowball from 'snowball';


const stemmer = new Snowball('English'); // we only support english indexing for now

export function buildSearchRegexp(searchText){
  return new RegExp(
    (_.isEmpty(searchText))?
      '.^' :
      _.flatten(searchText
        .trim()
        .toLowerCase()
        .split(/[ \-\:]+/)
        .map((word)=>{
          stemmer.setCurrent(word);
          stemmer.stem();
          return [
            word,
            stemmer.getCurrent(),
          ];
        }))
    .join('|')
  , "ig");
}


export function highlightSearch(value, regexp){
  if(!_.isEmpty(value)){
    if(_.isArray(value)){
      return value.map((v)=>{
        return v.replace(regexp, "<span class=\"search-highlight\">$&</span>");
      });
    }else{
      return value.replace(regexp, "<span class=\"search-highlight\">$&</span>");
    }
  }else return value;
}
