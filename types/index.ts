export interface FigmaColor { r: number; g: number; b: number; a: number }
export interface FigmaRect  { x: number; y: number; width: number; height: number }

export interface FigmaNode {
  id:                   string;
  name:                 string;
  type:                 string;
  absoluteBoundingBox?: FigmaRect;
  fills?:               Array<{ type: string; color?: FigmaColor; opacity?: number }>;
  strokes?:             Array<{ type: string; color?: FigmaColor }>;
  strokeWeight?:        number;
  cornerRadius?:        number;
  opacity?:             number;
  paddingLeft?:         number;
  paddingRight?:        number;
  paddingTop?:          number;
  paddingBottom?:       number;
  itemSpacing?:         number;
  style?: {
    fontFamily?:          string;
    fontSize?:            number;
    fontWeight?:          number;
    lineHeightPx?:        number;
    letterSpacing?:       number;
    textAlignHorizontal?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
  };
  effects?: Array<{
    type: 'DROP_SHADOW' | 'INNER_SHADOW';
    color?: FigmaColor;
    offset?: { x: number; y: number };
    radius?: number;
    spread?: number;
    visible: boolean;
  }>;
  characters?: string;
}

export interface NormalizedColor { r: number; g: number; b: number; a: number }

export interface PropertyBag {
  x?: number; y?: number; width?: number; height?: number;
  fillColor?: NormalizedColor;
  strokeColor?: NormalizedColor;
  textColor?: NormalizedColor;
  strokeWeight?: number;
  borderRadius?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: string;
  paddingTop?: number; paddingRight?: number;
  paddingBottom?: number; paddingLeft?: number;
  gap?: number;
  opacity?: number;
  boxShadow?: string;
  textContent?: string;
}

export interface ComparisonResult {
  property: string;
  figmaValue: unknown;
  actualValue: unknown;
  passed: boolean;
  diff?: string;
}

export interface NodeValidationResult {
  figmaNodeId: string;
  selector: string;
  label: string;
  results: ComparisonResult[];
  pixelDiff?: number;
  passed: boolean;
}

export interface MappingEntry {
  figmaNodeId: string;
  selector: string;
  label: string;
  url?: string;
}

export interface MappingConfig { nodes: MappingEntry[] }
