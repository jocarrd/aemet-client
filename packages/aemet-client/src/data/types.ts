export interface Municipality {
  ineCode: string;
  name: string;
  lat: number;
  lon: number;
  aliases?: readonly string[];
  population?: number;
}
