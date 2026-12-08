/**
 * box.js - box element for blessed
 * Copyright (c) 2013-2015, Christopher Jeffrey and contributors (MIT License).
 * https://github.com/chjj/blessed
 */

/**
 * Modules
 */

import * as elementMod from './element.js';
import { BoxOptions, BoxInterface } from '../types/index';

const BlessedElement: new (
  options?: BoxOptions
) => BoxInterface & Record<string, any> = elementMod.default as unknown as new (
  options?: BoxOptions
) => BoxInterface & Record<string, any>;

/**
 * Box - Modern ES6 Class
 */

class Box extends BlessedElement {
  type = 'box';

  constructor(options?: BoxOptions) {
    // Handle malformed options gracefully
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      options = {};
    }

    super(options);
  }
}

/**
 * Factory function for backward compatibility
 */
function box(options?: BoxOptions): BoxInterface {
  return new Box(options) as BoxInterface;
}

// Attach the class as a property for direct access
box.Box = Box;
if (typeof elementMod.registerBoxClass === 'function') {
  elementMod.registerBoxClass(Box);
}

/**
 * Expose
 */

export default box;
