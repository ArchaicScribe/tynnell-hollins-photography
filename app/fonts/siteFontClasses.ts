// Every face a theme can pick, for the layouts that follow the Design settings.
import { tangerine, poppinsHeading, poppinsBody, abrilFatface, cormorant, barlow, jost, parisienne, birthstone } from './fonts'

export const siteFontClasses = [tangerine, poppinsHeading, poppinsBody, abrilFatface, cormorant, barlow, jost, parisienne, birthstone]
  .map((font) => font.variable)
  .join(' ')
