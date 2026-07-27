import { Locale } from '/imports/locales/';
import './dataStatsDistribution.html';
import * as d3 from "d3";


Template.dataStatsDistribution.onCreated(function(){
  const values = this.data.values;
  this.valuesCounts = {};
  this.maxCount = 0;
  this.empty = 0;
  this.filled = 0;

  for (i = 0; i < values.length; i += 1) {
    const value = values[i];
    this.valuesCounts[value] = (this.valuesCounts[value] || 0) + 1;
    if(this.valuesCounts[value] > this.maxCount){
      this.maxCount = this.valuesCounts[value];
    }
    if(s.isBlank(value)) this.empty++; else this.filled++;
  }
  this.uniqueValues = _.keys(this.valuesCounts);
  this.unique = this.uniqueValues.length;
  this.valueCount = values.length;

  this.percentempty = this.empty*100/this.valueCount;
  this.percentfilled = this.filled*100/this.valueCount;
  this.percentuniques = this.unique*100/this.valueCount;

  // as result can be bimodal or multi-modal, the returned result is provided as an array mode of [3, 5, 4, 4, 1, 1, 2, 3] = [1, 3, 4]
  this.modes = [];
  for (let value in this.valuesCounts){
    if (this.valuesCounts.hasOwnProperty(value)) {
      if (this.valuesCounts[value] == this.maxCount) {
        this.modes.push(value);
      }
    }
  }
});


Template.dataStatsDistribution.onRendered(function () {
  const data = this.valuesCounts;

  // data.unshift(['Value','Occurences']);


  barchart(this.$('.distribution_historgram')[0], data)
});



function barchart(element, data){
  const keys = _.keys(data);
  const values = keys.map(function(k) { return data[k]; });
  const maxVal = Math.max(...values);

  console.log("data", data, keys, values, maxVal);

  // set the dimensions and margins of the graph
  const margin = {top: 10, right: 30, bottom: 30, left: 40},
      width = Math.max(480, (element.clientWidth - 100)) - margin.left - margin.right,
      height = Math.max(100, (70 + (keys.length * 15))) - margin.top - margin.bottom;

  // append the svg object to the body of the page
  const svg = d3.select(element)
    .append("svg")
    .attr('class', 'm-auto')
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    // .attr("preserveAspectRatio", "xMinYMin meet")
    // .attr("viewBox", "0 0 960 500")
    .append("g")
    .attr("transform", `translate(${margin.left}, ${margin.top})`);

  // Add X axis
    const x = d3.scaleLinear()
      .domain([0, maxVal])
      .range([ 0, width]);
    const xAxisTicks = x.ticks().filter(Number.isInteger);

    svg.append("g")
      .attr("transform", "translate(0," + height + ")")
      .call(d3.axisBottom(x).tickValues(xAxisTicks).tickFormat(d3.format('~s')))
      // .selectAll("text")
        // .attr("transform", "translate(-10,0)rotate(-45)")
        .style("text-anchor", "end");

    // Y axis
    const y = d3.scaleBand()
      .range([ 0, height ])
      .domain(keys)
      .padding(.1);
    svg.append("g")
      .call(d3.axisLeft(y))

    //Bars
    svg.selectAll("rect")
      .data(keys)
      .enter()
      .append("rect")
      .attr("x", x(0) )
      .attr("y", function(k) { return y(k); })
      .attr("width", function(k) { return x(data[k]); })
      .attr("height", y.bandwidth() )
      .attr("fill", "#505050")


}
