"""A car's body as one smooth field, from the lines in its spec (see cars.py)."""
import numpy as np

from surface import F, Outline, curve, smax, smin, step


class Body:
    def __init__(self, c):
        self.c = c
        self.lower = Outline(c["lower"], c.get("lowerSoft", 3))
        self.cabin = Outline(c["cabin"], c.get("cabinSoft", 3))
        self.plan = curve(c["plan"], 5)
        self.section = curve(c["section"], 3.5)
        self.noseSweep, self.tailSweep = curve([(-60, 0), (0, 0), *c["noseSweep"]], 3), curve([(-60, 0), (0, 0), *c["tailSweep"]], 3)
        self.glassSweep = curve([(-60, 0), (0, 0), *c["screenSweep"]], 4)
        self.rearSweep = curve([(-60, 0), (0, 0), *c["rearSweep"]], 4)
        self.belt = curve(c["belt"], 5)
        self.cabinPlan = curve(c["cabinPlan"], 8)
        self.lean = curve(c["lean"], 4)
        self.crown = curve(c["crown"], 8)
        self.dome = curve(c["dome"]["line"], 6), curve(c["dome"]["rise"], 8), c["dome"]["edge"]
        self.creases = [(curve(k["line"], k.get("soft", 6)), curve(k["depth"], 10), k) for k in c["creases"]]

    def fine(self, on):
        self.lower.fine = self.cabin.fine = on

    def half_width(self, y, z):
        """How far out the side of the body is."""
        w = self.plan(z) + self.section(y)
        for line, depth, k in self.creases:
            t = y - line(z)
            below = np.exp(np.minimum(t, 0) / k["below"]) * step((k["edge"] - t) / (2 * k["edge"]))
            above = np.exp(-np.maximum(t, 0) / k["above"]) * step((t + k["edge"]) / (2 * k["edge"])) if k.get("above") else 0
            w = w - depth(z) * (below - above * k.get("rise", 0))
        for at, r in ((self.c["front"], self.c["arch"]), (self.c["rear"], self.c["arch"])):
            d = np.hypot(y - self.c["axle"], z - at) - r
            w = w + self.c["flare"] * np.exp(-np.square(np.maximum(d, 0) / 5.0)) * step((y - 12) / 15)
        return w

    def shell(self, x, y, z):
        """The painted body with the cabin on it, before the wheel arches are cut."""
        c = self.c
        x = np.abs(x)
        L = c["length"]
        front, back = 1 - step((z - 15) / 95), step((z - (L - 110)) / 95)
        zz = z - self.noseSweep(x) * front + self.tailSweep(x) * back
        yy = y + self.crown(z) * np.square(x / 80) * step((y - 55) / 25)
        # the middle of the bonnet stands a little higher than its edges
        line, rise, edge = self.dome
        yy = yy - rise(z) * step((line(z) - x) / edge + 0.5) * step((y - 60) / 15)
        body = smax(self.lower(zz, yy), x - self.half_width(y, z), c.get("shoulder", 12))
        roof, side = self.cabin_faces(x, y, z)
        cab = smax(roof, side, c.get("cantrail", 9))
        return smin(body, cab, c.get("waist", 3)).astype(F)

    def cabin_faces(self, x, y, z):
        """The two surfaces the cabin is made of: the screens and roof, and the sides. The pillars are where they meet."""
        c = self.c
        x = np.abs(x)
        mid = c["cabinMid"]
        zc = z - self.glassSweep(x) * (1 - step((z - mid + 70) / 90)) + self.rearSweep(x) * step((z - mid + 20) / 90)
        yc = y + c["roofCrown"] * np.square(x / 60)
        side = x - (self.cabinPlan(z) - self.lean(y))
        return self.cabin(zc, yc), side * 0.9

    def past_pillar(self, x, y, z):
        """How far a point on the cabin is from the corner between screen and side: positive on the screen."""
        roof, side = self.cabin_faces(x, y, z)
        return roof - side

    def wheels(self, x, y, z):
        c = self.c
        x = np.abs(x)
        a = np.minimum(np.hypot(y - c["axle"], z - c["front"]), np.hypot(y - c["axle"], z - c["rear"])) - c["arch"]
        return np.maximum(a, 58 - x)

    def __call__(self, x, y, z):
        return np.maximum(self.shell(x, y, z), -self.wheels(x, y, z)).astype(F)
