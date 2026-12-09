import { positionTour } from './onboarding-tour.component';

describe('Tour tooltip layout', () => {
  it('places the tooltip beside the real button on a wide screen', () => {
    const anchor = { left: 30, top: 140, width: 116, height: 48 };
    const tip = positionTour(anchor, 1280, 840);
    expect(tip.side).toBe('right');
    expect(tip.left).toBeGreaterThan(anchor.left + anchor.width);
  });
  it('keeps mobile tooltips in view, picking the side with vertical space', () => {
    const top = positionTour({ left: 242, top: 165, width: 112, height: 46 }, 390, 844);
    expect(top.side).toBe('below');
    expect(top.left + top.width).toBeLessThan(390);
    const bottom = positionTour({ left: 25, top: 655, width: 170, height: 50 }, 390, 750);
    expect(bottom.side).toBe('above');
    expect(bottom.top).toBeLessThan(655);
    expect(bottom.maxHeight).toBeGreaterThan(220);
  });
});
