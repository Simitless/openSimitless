import { Locale } from '/imports/locales/';
import './dataStatsAverage.html';


Template.dataStatsAverage.onCreated(function(){
  const values = this.data.values.filter((v)=>{return !s.isBlank(v);}).map((v)=>{return Number.parseFloat(v);});
  // console.log("VALUES", values);
  let total = 0;
  let numVals = 0;
  values.forEach((v)=>{
    if(!s.isBlank(v)){
      total += v;
      numVals++;
    }
    console.log("values", !s.isBlank(v), total, numVals);
  });
  this.average = total / numVals;
  this.sum = total;
  this.median = (numVals % 2 === 0 )? /* is even*/(values[numVals / 2 - 1] + values[numVals / 2]) / 2 /* average of two middle values*/ : /* is odd*/ median = values[(numVals - 1) / 2]; /* middle number only*/
});
