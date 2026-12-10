"use strict"
onmessage = function(a) {
try {
    a = a.data;
    if (!Array.isArray(a)) a = [a];
    for (var i=0;i<a.length;i++) {
        let b = a[i];
        let t0 = performance.now();
        switch (b.action) {
            case "load":
                runstate = states.paused;
                load(b.data);
            break;
            case "run":
                if (runstate==states.paused||runstate==states.breakpoint) {
                    runstate = states.running;
                    setTimeout(tick, 0);
                } else {
                    postMessage({event: "error", message: "Unable to unpause, wrong runstate",data:{runstate}})
                }
            break;
            case "unpausebreakpoint":
                if (runstate==states.breakpoint) {
                    runstate = states.running;
                    setTimeout(tick, 0);
                } else {
                    postMessage({event: "warning", message: "Unable to unpause breakpoint, wrong runstate",data:{runstate}})
                }
            break;
            case "stop":
                if (runstate==states.running||runstate==states.breakpoint) {
                    runstate = states.paused;
                } else {
                    postMessage({event: "error", message: "Unable to pause, wrong runstate",data:{runstate}})
                }
            break;
            case "input":
                if (runstate==states.input) {
                    memblocks[rmbp][rmp] = b.data.charCodeAt(0);
                    runstate = states.running;
                    setTimeout(tick, 0);
                } else {
                    postMessage({event:"error", message: "Unable to handle input event: program not waiting for input"});
                }
            break;
            case "eval":
                let x = self.eval(b.data);
                postMessage({event: "eval", returnvalue: x});
            break;
        }
        postMessage({event: "processed", action: b.action, runtime:performance.now()-t0});
    }
} catch(e) {
    postMessage({event:"error", message: "Unexpected error: "+e.message});
    console.error(e);
}
}
function load(data) {
    memblocks = [new Uint8Array(65536)];
    rip = 0;
    rmp = 0;
    rmbp = 0;
    data = data.split("");
    prog = [];
    // remove comments in bf in code
    for (var i=0;i<data.length;i++) {
        if (data[i]==="+"||data[i]==="-"||data[i]===">"||data[i]==="<"||data[i]==="["||data[i]==="]"||data[i]==="."||data[i]===","||data[i]=='_') {
            prog[prog.length]=data[i];
        }
    }
    data = prog;
    prog = [];
    // remove redundant statements and simplify repeated ones
    var toState = {"+":"+","-":"+",">":">","<":">",".":".",",":",","[":"[","]":"]","_":"_"};
    var inversedState = {"+":"-",">":"<"};
    var state = toState[data[0]];
    var statecount = state===data[0] ? 1 : -1;
    for (i=1;i<data.length;i++) {
        if (toState[data[i]]===state&&data[i]!=="["&&data[i]!=="]") {
            if (state===data[i]) {
                statecount++;
            } else {
                statecount--;
            }
        } else {
            if (data[i-1]==="["||data[i-1]==="]") {
                prog[prog.length] = [state];
            } else if (statecount>0) {
                prog[prog.length] = [state,statecount];
            } else if (statecount<0) {
                prog[prog.length] = [inversedState[state],-statecount];
            }
            //prog[prog.length] = [data[i-1],statecount];
            state = toState[data[i]];
            statecount = state===data[i] ? 1 : -1;
        }
    }
    prog[prog.length] = [data[i-1],statecount];
    data = prog;
    // replace certain patterns with the set instruction
    data[data.length] = ["no-op",0]; // last instruction shouldn't be + or -
    prog = [];
    var t = data.length-3;
    for (i=0;i<t;i++) {
        if (data[i][0]==="["&&(data[i+1][0]==="-"||data[i+1][0]==="+")&&data[i+1][1]===1&&data[i+2][0]==="]") {
            prog[prog.length] = ["s",0];
            i += 2;
            if (i>=t) break;
            if (data[i+1][0]==="+") {
                prog[prog.length-1][1] = data[i+1][1];
                i++;
            } else if (data[i+1][0]==="-") {
                prog[prog.length-1][1] = -data[i+1][1];
                i++;
            }
        } else {
            prog[prog.length] = data[i];
        }
    } // note that the no-op (i+1 (needs to be checked)) is discarded
    prog[prog.length] = data[i];
    if (data[i+1][0]!=="no-op") prog[prog.length] = data[i+1];
    // jump mapping
    for (var i=0;i<prog.length;i++) {
        if (prog[i][0]==="[") {
            var s = 1;
            var j = i;
            while (s!==0&&j<(prog.length-1)) {
                j++;
                if (prog[j][0]==="[") s++;
                if (prog[j][0]==="]") s--;
            }
            prog[i][1] = j;
        } else if (prog[i][0]==="]") {
            var s = -1;
            var j = i;
            while (s!==0&&j>0) {
                j--;
                if (prog[j][0]==="[") s++;
                if (prog[j][0]==="]") s--;
            }
            prog[i][1] = j;
        }
    }
    postMessage({event: "loaded", data: prog})
}
var states = {done: 0, error: 1, input: 2, paused: 3, breakpoint: 4, running: 5}
/* done: program has finished execution
   error: an unrecovarable error has occured
   input: waiting for input
   paused: paused (general)
   breakpoint: paused due to breakpoint (slightly weaker variant of pause)
   running: running

   other states (not implemented): output io bound
*/
var runstate = states.done;
var trace = false;
var rip = 0; // instruction pointer
var rmp = 0; // memory pointer (relative to block)
var memblocks = []; // list of all memory blocks
var rmbp = 0; // memory block pointer
var prog = []; // program instructions
var ioBuf = ""; // buffer for io;
var lastTickEnd = performance.now()
function tick() {
try {
    if (runstate!=states.running) return;
    var instructions = 250000;
    if (trace) instructions = 1;
    for (var i=0;i<instructions;i++) {
        switch (prog[rip][0]) {
            case "+":
                memblocks[rmbp][rmp] += prog[rip][1];
            break;
            case "-":
                memblocks[rmbp][rmp] -= prog[rip][1];
            break;
            case ">":
                rmp+=prog[rip][1];
                if (rmp>65535) {
                    rmbp+=rmp>>16;
                    if (!memblocks[rmbp]) {
                        memblocks[rmbp] = new Uint8Array(65536);
                    }
                    rmp=rmp&65535;
                }
            break;
            case "<":
                rmp-=prog[rip][1];
                if (rmp<0) {
                    rmbp-=((-rmp)>>16)+1;
                    if (rmbp<0) {
                        runstate=states.error;
                        i=Infinity;
                        postMessage({event:"error", message:"Memory acces error:\nMemory pointer became negative"});
                    }
                    rmp=rmp&65535;
                }
            break;
            case "[":
                if (!memblocks[rmbp][rmp]) {
                    rip = prog[rip][1];
                }
            break;
            case "]":
                if (memblocks[rmbp][rmp]) {
                    rip = prog[rip][1];
                }
            break;
            case "s":
                memblocks[rmbp][rmp] = prog[rip][1];
            break;
            case ".":
                for (var j=0;j<prog[rip][1];j++) {
                    ioBuf += String.fromCharCode(memblocks[rmbp][rmp]);
                }
            break;
            case ",":
                if (ioBuf) postMessage({event:"output",data:ioBuf});
                ioBuf = "";
                postMessage({event:"input",length:prog[rip][1]});
                runstate=states.input;
                i=Infinity;
            break;
            case "_":
                postMessage({event:"breakpoint",rip,mem:memblocks[rmbp],rmbp,rmp});
                runstate=states.breakpoint;
                i=Infinity
            break;
        }
        if (trace&&runstate==states.running) {
            postMessage({event:"breakpoint",rip,mem:memblocks[rmbp],rmbp,rmp});
            if (runstate==states.running) runstate=states.breakpoint;
        }
        rip++;
        if (rip>=prog.length) {
            runstate=states.done;
            break;
        }
    }
    if (ioBuf.length>0) {
        postMessage({event:"output",data:ioBuf});
        ioBuf = "";
    }
    if (runstate==states.running) {
        setTimeout(tick,0)
    } else if (runstate==states.done) {
        postMessage({event: "done", note: "This event can be triggered before input has been given."})
    }
    console.log(performance.now()-lastTickEnd);
    lastTickEnd = performance.now();
} catch (e) {
    runstate=states.error;
    postMessage({event:"error",message: "Unexpected error: "+e.message});
    console.error(e);
}
}
