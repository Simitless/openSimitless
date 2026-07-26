export default function getColor(className){
  return getComputedStyle(document.querySelector(":root")).getPropertyValue(className).trim();
}
