import config from "../../src/aws-exports.js";
import {publishedBoardLoader} from "./publishedBoard.mjs";

export const loadBoard=publishedBoardLoader({
  endpoint:config.aws_appsync_graphqlEndpoint,
  apiKey:config.aws_appsync_apiKey,
});
