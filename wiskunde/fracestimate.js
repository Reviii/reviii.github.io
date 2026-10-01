function Frac(a,b) {
    this.a = BigInt(a);
    this.b = BigInt(b);
}
Frac.fromString = function(s) {
    let a = 0n;
    let b = 1n;
    let inDecimals = false;
    for (let i=0;i<s.length;i++) {
        if (s.charCodeAt(i)>=48&&s.charCodeAt(i)<=57) {
            a = a*10n+BigInt(s.charCodeAt(i)-48);
            if (inDecimals) b *= 10n;
        } else if (s.charAt(i)=="."||s.charAt(i)==",") {
            inDecimals = true;
            b = 1n;
        } else if (s.charAt(i)==" ") {
            // ignore
        } else {
            throw new Error("Unexpected character");
        }
    }
    return new Frac(a,b);
}
/*Frac.fromString = function(s) {
    s = s.split(".", 2);
    let decimals = s.length === 1 ? 0 : s[1].length;
    s = s.join("");
    return new Frac(s, "1".padEnd(decimals+1, "0"));
}*/
Frac.prototype.floor = function() {
    return this.a/this.b;
}
Frac.prototype.clone = function() {
    return new Frac(this.a, this.b);
}
Frac.prototype.add = function(frac) {
    let b = this.b*frac.b;
    let a = this.a*frac.b+frac.a*this.b;
    let g = gcd(a,b);
    a /= g;
    b /= g;
    return new Frac(a,b);
}
Frac.prototype.sub = function(frac) {
    let b = this.b*frac.b;
    let a = this.a*frac.b-frac.a*this.b;
    let g = gcd(a,b);
    a /= g;
    b /= g;
    return new Frac(a,b);
}
Frac.prototype.subFast = function(frac) {
    return new Frac(this.a*frac.b-frac.a*this.b, this.b*frac.b);
}
Frac.prototype.addInt= function(n) {
    let a = this.a+n*this.b;
    return new Frac(a, this.b);
}
Frac.prototype.abs = function() {
    if (this.a<0) return new Frac(-this.a, this.b);
    return this.clone();
}
Frac.prototype.invert = function() {
    let a = this.a;
    let b = this.b;
    return new Frac(b,a);
}
Frac.prototype.toString = function() {
    return this.a+"/"+this.b;
}
Frac.prototype.decimalExpansion = function(decimals) {
  let out = this.floor()+"."
  let x = this.a%this.b;
  for (let i=0;i<decimals;i++) {
    x*=10n;
    out += x/this.b
    x = x%this.b;
  }
  return out;
}
Frac.prototype.toNumber = function() {
    return Number(this.a)/Number(this.b);
}
function gcd(a,b) {
    if (typeof a!=="bigint"||typeof b!=="bigint") throw new Error("Invalid input type, expected bigint");
    if (a<0n) a = -a;
    if (b<0n) b = -b;
    while (b!==0n) {
        let t = a%b;
        a = b;
        b = t;
    }
    return a;
}
/*function continuedFrac(x, n) {
    let out = [];
    for (let i=0;i<n;i++) {
        out[i] = Math.floor(x);
        if (x===Math.floor(x)) break;
        x = 1/(x-Math.floor(x));
    }
    n = out.length;
    let frac = new Frac(out[n-1],1);
    for (let i=n-2;i>=0;i--) {
        frac = frac.invert().add(new Frac(out[i], 1));
    }
    return frac;
}*/
function continuedFrac(x, n) {
    let out = [];
    x = x.clone();
    for (let i=0;x.b!=0n;i++) {
        out[i] = x.floor();
        x.a -= x.floor()*x.b;
        x = x.invert();
    }
    return out;
}
function reduceContinuedFrac(inp, n) {
    n = Math.min(inp.length, n);
    let frac = new Frac(inp[n-1],1);
    for (let i=n-2;i>=0;i--) {
        frac = frac.invert().addInt(inp[i]);
    }
    return frac;
}
