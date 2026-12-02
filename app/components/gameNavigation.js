import {mlbKrillionEnabled} from "../mlb-krillion/enabled";
export const gameLinks = [
  ...(mlbKrillionEnabled?[{href:"/mlb-krillion",label:"MLB Krillion"}]:[]),
  {
    "href": "/strikeout",
    "label": "Strikeout"
  },
  {
    "href": "/162-0",
    "label": "162-0"
  },
  {
    "href": "/reverseimmaculate",
    "label": "Reverse Immaculate"
  },
  {
    "href": "/higherlower",
    "label": "Higher Lower"
  },
  {
    "href": "/statstack",
    "label": "Stat Stack"
  }
];
