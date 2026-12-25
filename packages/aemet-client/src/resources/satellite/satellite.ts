import { AemetError } from "../../errors.js";
import type { RequestOptions } from "../../transport.js";
import { Resource, type FileUrl } from "../base.js";
import { SATELLITE_PRODUCTS, type SatelliteImage, type SatelliteProduct } from "./types.js";

const PRODUCTS = new Set<string>(Object.values(SATELLITE_PRODUCTS));
const LABEL = "Satellite image";

export class SatelliteResource extends Resource {
  async productUrl(product: SatelliteProduct, options: RequestOptions = {}): Promise<FileUrl> {
    assertProduct(product);
    return this.fileUrl(`/satelites/producto/${product}`, LABEL, options);
  }

  async productImage(
    product: SatelliteProduct,
    options: RequestOptions = {},
  ): Promise<SatelliteImage> {
    assertProduct(product);
    return this.file(`/satelites/producto/${product}`, LABEL, options);
  }
}

function assertProduct(product: string): void {
  if (!PRODUCTS.has(product)) {
    throw new AemetError(
      `Invalid satellite product: ${JSON.stringify(product)}. Expected one of ${[...PRODUCTS].join(", ")}.`,
    );
  }
}
