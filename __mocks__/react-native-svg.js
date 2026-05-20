const React = require('react');
const { View } = require('react-native');

const Svg = ({ children, ...props }) => React.createElement(View, props, children);

const createSvgComponent = (name) => {
  const Component = (props) => React.createElement(View, props);
  Component.displayName = name;
  return Component;
};

module.exports = {
  __esModule: true,
  default: Svg,
  Svg,
  Circle: createSvgComponent('Circle'),
  ClipPath: createSvgComponent('ClipPath'),
  Defs: createSvgComponent('Defs'),
  Ellipse: createSvgComponent('Ellipse'),
  G: createSvgComponent('G'),
  Image: createSvgComponent('Image'),
  Line: createSvgComponent('Line'),
  LinearGradient: createSvgComponent('LinearGradient'),
  Path: createSvgComponent('Path'),
  Pattern: createSvgComponent('Pattern'),
  Polygon: createSvgComponent('Polygon'),
  Polyline: createSvgComponent('Polyline'),
  RadialGradient: createSvgComponent('RadialGradient'),
  Rect: createSvgComponent('Rect'),
  Stop: createSvgComponent('Stop'),
  Symbol: createSvgComponent('Symbol'),
  Text: createSvgComponent('Text'),
  TextPath: createSvgComponent('TextPath'),
  TSpan: createSvgComponent('TSpan'),
  Use: createSvgComponent('Use'),
};
