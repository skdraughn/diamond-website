import { getHigherLowerModeDefinitions } from "./higherLowerDataset.js";

const images = ['/collection_images/pedro_martinez.jpg', '/collection_images/juan_soto.jpg', '/collection_images/david_freese.jpg', '/collection_images/trae_turner.jpg', '/collection_images/bryce_harper.jpg', '/collection_images/ricky_henderson.jpg'];
export const getHigherLowerGameModes = (metadata) => getHigherLowerModeDefinitions(metadata)
  .map((mode, index) => ({ ...mode, image: images[index] }));

// Generic categories for surfaces that do not display a selected dataset year.
export const higherLowerGameModes = getHigherLowerGameModes();
