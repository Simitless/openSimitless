import { Locale } from '/imports/locales/';
import './dataStatsText.html';

// TODO MORE STATS ON READABILITY ? https://www.simoahava.com/analytics/calculate-readability-scores-for-content/


Template.dataStatsText.onCreated(function(){
  // console.log("dataStatsText", this);

  //some calculations based on https://github.com/msquitieri/wordsmith-js/blob/master/src/models/wordsmith.js
  this.stats = this.data && this.data.values && _.compact(this.data.values.map((v)=>{
    if(!s.isBlank(v)){
      console.log("value", v);
      const words = v.replace(/[^-'0-9a-zÀ-ÿÀ-ÖØ-öø-ÿ\s\r\n]/uig,' ').split(/\r\n|\r|\n|\s/);
      const lines = _.compact(v.split(/\r\n|\r|\n/));
      const sentences = _.compact(v.split(/[\.?!]/));
      const spaceLessLength = v.replace(/\r\n|\r|\n|\s/ig, '').length
      const valueCount = {};
      let maxCount = 0;
      let longestWord = 0;
      let shortestWord = Infinity;
      for (let i = 0; i < words.length; i++) {
        const word = words[i];
        valueCount[word] = (valueCount[word] || 0) + 1;
        if(valueCount[word] > maxCount) maxCount = valueCount[word];
        if(word.length > longestWord) longestWord = word.length;
        if(word.length < shortestWord) shortestWord = word.length;
      }
      const uniqueValues = _.keys(valueCount);

      return {
        length: v.length,
        lengthww: spaceLessLength,
        numLines: lines.length,
        numWords: words.length,
        numSentences: sentences.length,
        uniqueWords: uniqueValues,
        numUniqueWords: uniqueValues.length,
        percentUniqueWords: uniqueValues.length * 100 / words.length,
        lengthOfShortestWord: shortestWord,
        lengthOfLongestWord: longestWord,
        avgWordLength: spaceLessLength / words.length,
        avgWordsPerLine: words.length / lines.length,
        avgWordsPerSentence: words.length / sentences.length,
        // readabilityScore: ,
        // readtime: ,
      };
    }
  })) || [];


  const globalStats = {
    length: 0,
    lengthww: 0,
    numLines: 0,
    numWords: 0,
    numSentences: 0,

    uniqueWords: [],
    numUniqueWordsAverage: 0,
    percentUniqueWordsAverage: 0,
    lengthOfLongestWord: 0,
    lengthOfShortestWord: Infinity,
    lengthOfLongestWordAverage: 0,
    lengthOfShortestWordAverage: 0,
    avgWordLengthAverage: 0,
    avgWordsPerLineAverage: 0,
    avgWordsPerSentenceAverage: 0,
  };

  this.stats.forEach((s)=>{
    globalStats.length += s.length;
    globalStats.lengthww += s.lengthww;
    globalStats.numLines += s.numLines;
    globalStats.numWords += s.numWords;
    globalStats.numSentences += s.numSentences;
    s.uniqueWords.forEach((w)=>{ if(!~globalStats.uniqueWords.indexOf(w)) globalStats.uniqueWords.push(w); });
    globalStats.numUniqueWordsAverage += s.numUniqueWords; // /this.stats.length at end
    globalStats.percentUniqueWordsAverage += s.percentUniqueWords; // /this.stats.length at end

    if(s.lengthOfLongestWord > globalStats.lengthOfLongestWord) globalStats.lengthOfLongestWord = s.lengthOfLongestWord;
    if(s.lengthOfShortestWord < globalStats.lengthOfShortestWord) globalStats.lengthOfShortestWord = s.lengthOfShortestWord;

    globalStats.lengthOfLongestWordAverage += s.lengthOfLongestWord;
    globalStats.lengthOfShortestWordAverage += s.lengthOfShortestWord;

    globalStats.avgWordLengthAverage += s.avgWordLength;
    globalStats.avgWordsPerLineAverage += s.avgWordsPerLine;
    globalStats.avgWordsPerSentenceAverage += s.avgWordsPerSentence;
  });

  globalStats.lengthAverage = globalStats.length/this.stats.length;
  globalStats.lengthwwAverage = globalStats.lengthww/this.stats.length;
  globalStats.numLinesAverage = globalStats.numLines/this.stats.length;
  globalStats.numWordsAverage = globalStats.numWords/this.stats.length;
  globalStats.numSentencesAverage = globalStats.numSentences/this.stats.length;

  globalStats.numUniqueWords = globalStats.uniqueWords.length;
  globalStats.percentUniqueWords = globalStats.numUniqueWords * 100 / globalStats.numWords;
  globalStats.numUniqueWordsAverage = globalStats.numUniqueWordsAverage/this.stats.length;
  globalStats.percentUniqueWordsAverage = globalStats.percentUniqueWordsAverage/this.stats.length;
  globalStats.lengthOfLongestWordAverage = globalStats.lengthOfLongestWordAverage/this.stats.length;
  globalStats.lengthOfShortestWordAverage = globalStats.lengthOfShortestWordAverage/this.stats.length;
  globalStats.avgWordLengthAverage = globalStats.avgWordLengthAverage/this.stats.length;
  globalStats.avgWordsPerLineAverage = globalStats.avgWordsPerLineAverage/this.stats.length ;
  globalStats.avgWordsPerSentenceAverage = globalStats.avgWordsPerSentenceAverage/this.stats.length;
  globalStats.avgWordLength = globalStats.lengthww / globalStats.numWords;
  globalStats.avgWordsPerLine = globalStats.numWords / globalStats.numLines;
  globalStats.avgWordsPerSentence = globalStats.numWords / globalStats.numSentences;

  this.globalStats = globalStats;
  // console.log("globalStats", globalStats, _.keys(globalStats));
});
