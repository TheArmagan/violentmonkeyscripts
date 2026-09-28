// ==UserScript==
// @name        pixivutils
// @namespace   pixivutils
// @match       https://www.pixiv.net/*
// @noframes
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       GM_xmlhttpRequest
// @grant       GM_webRequest
// @grant       unsafeWindow
// @connect     *
// @version     2026.9.28.1438
// @author      TheArmagan
// @license     GPL-3.0-only
// @description 2026-09-28T11:38:32.816Z
// ==/UserScript==
(()=>{var jt=Object.create;var gt=Object.defineProperty;var Ut=Object.getOwnPropertyDescriptor;var Gt=Object.getOwnPropertyNames;var Yt=Object.getPrototypeOf,Vt=Object.prototype.hasOwnProperty;var I=(e,t)=>()=>(t||e((t={exports:{}}).exports,t),t.exports);var Kt=(e,t,r,n)=>{if(t&&typeof t=="object"||typeof t=="function")for(let a of Gt(t))!Vt.call(e,a)&&a!==r&&gt(e,a,{get:()=>t[a],enumerable:!(n=Ut(t,a))||n.enumerable});return e};var Jt=(e,t,r)=>(r=e!=null?jt(Yt(e)):{},Kt(t||!e||!e.__esModule?gt(r,"default",{value:e,enumerable:!0}):r,e));var ct=I((Et,Q)=>{(function(e,t){typeof define=="function"&&define.amd?define(t):typeof Q=="object"&&Q.exports?Q.exports=t():e.EvEmitter=t()})(typeof window<"u"?window:Et,function(){"use strict";function e(){}var t=e.prototype;return t.on=function(r,n){if(!(!r||!n)){var a=this._events=this._events||{},s=a[r]=a[r]||[];return s.indexOf(n)==-1&&s.push(n),this}},t.once=function(r,n){if(!(!r||!n)){this.on(r,n);var a=this._onceEvents=this._onceEvents||{},s=a[r]=a[r]||{};return s[n]=!0,this}},t.off=function(r,n){var a=this._events&&this._events[r];if(!(!a||!a.length)){var s=a.indexOf(n);return s!=-1&&a.splice(s,1),this}},t.emitEvent=function(r,n){var a=this._events&&this._events[r];if(!(!a||!a.length)){a=a.slice(0),n=n||[];for(var s=this._onceEvents&&this._onceEvents[r],l=0;l<a.length;l++){var u=a[l],f=s&&s[u];f&&(this.off(r,u),delete s[u]),u.apply(this,n)}return this}},t.allOff=function(){delete this._events,delete this._onceEvents},e})});var tt=I((Ce,Z)=>{(function(e,t){typeof define=="function"&&define.amd?define(t):typeof Z=="object"&&Z.exports?Z.exports=t():e.getSize=t()})(window,function(){"use strict";function t(d){var b=parseFloat(d),v=d.indexOf("%")==-1&&!isNaN(b);return v&&b}function r(){}var n=typeof console>"u"?r:function(d){console.error(d)},a=["paddingLeft","paddingRight","paddingTop","paddingBottom","marginLeft","marginRight","marginTop","marginBottom","borderLeftWidth","borderRightWidth","borderTopWidth","borderBottomWidth"],s=a.length;function l(){for(var d={width:0,height:0,innerWidth:0,innerHeight:0,outerWidth:0,outerHeight:0},b=0;b<s;b++){var v=a[b];d[v]=0}return d}function u(d){var b=getComputedStyle(d);return b||n("Style returned "+b+". Are you running this code in a hidden iframe on Firefox? See https://bit.ly/getsizebug1"),b}var f=!1,g;function h(){if(!f){f=!0;var d=document.createElement("div");d.style.width="200px",d.style.padding="1px 2px 3px 4px",d.style.borderStyle="solid",d.style.borderWidth="1px 2px 3px 4px",d.style.boxSizing="border-box";var b=document.body||document.documentElement;b.appendChild(d);var v=u(d);g=Math.round(t(v.width))==200,y.isBoxSizeOuter=g,b.removeChild(d)}}function y(d){if(h(),typeof d=="string"&&(d=document.querySelector(d)),!(!d||typeof d!="object"||!d.nodeType)){var b=u(d);if(b.display=="none")return l();var v={};v.width=d.offsetWidth,v.height=d.offsetHeight;for(var c=v.isBorderBox=b.boxSizing=="border-box",i=0;i<s;i++){var o=a[i],p=b[o],m=parseFloat(p);v[o]=isNaN(m)?0:m}var x=v.paddingLeft+v.paddingRight,k=v.paddingTop+v.paddingBottom,w=v.marginLeft+v.marginRight,B=v.marginTop+v.marginBottom,N=v.borderLeftWidth+v.borderRightWidth,q=v.borderTopWidth+v.borderBottomWidth,j=c&&g,ht=t(b.width);ht!==!1&&(v.width=ht+(j?0:x+N));var ft=t(b.height);return ft!==!1&&(v.height=ft+(j?0:k+q)),v.innerWidth=v.width-(x+N),v.innerHeight=v.height-(k+q),v.outerWidth=v.width+w,v.outerHeight=v.height+B,v}}return y})});var St=I((ze,et)=>{(function(e,t){"use strict";typeof define=="function"&&define.amd?define(t):typeof et=="object"&&et.exports?et.exports=t():e.matchesSelector=t()})(window,function(){"use strict";var t=function(){var r=window.Element.prototype;if(r.matches)return"matches";if(r.matchesSelector)return"matchesSelector";for(var n=["webkit","moz","ms","o"],a=0;a<n.length;a++){var s=n[a],l=s+"MatchesSelector";if(r[l])return l}}();return function(n,a){return n[t](a)}})});var Lt=I((Oe,it)=>{(function(e,t){typeof define=="function"&&define.amd?define(["desandro-matches-selector/matches-selector"],function(r){return t(e,r)}):typeof it=="object"&&it.exports?it.exports=t(e,St()):e.fizzyUIUtils=t(e,e.matchesSelector)})(window,function(t,r){"use strict";var n={};n.extend=function(l,u){for(var f in u)l[f]=u[f];return l},n.modulo=function(l,u){return(l%u+u)%u};var a=Array.prototype.slice;n.makeArray=function(l){if(Array.isArray(l))return l;if(l==null)return[];var u=typeof l=="object"&&typeof l.length=="number";return u?a.call(l):[l]},n.removeFrom=function(l,u){var f=l.indexOf(u);f!=-1&&l.splice(f,1)},n.getParent=function(l,u){for(;l.parentNode&&l!=document.body;)if(l=l.parentNode,r(l,u))return l},n.getQueryElement=function(l){return typeof l=="string"?document.querySelector(l):l},n.handleEvent=function(l){var u="on"+l.type;this[u]&&this[u](l)},n.filterFindElements=function(l,u){l=n.makeArray(l);var f=[];return l.forEach(function(g){if(g instanceof HTMLElement){if(!u){f.push(g);return}r(g,u)&&f.push(g);for(var h=g.querySelectorAll(u),y=0;y<h.length;y++)f.push(h[y])}}),f},n.debounceMethod=function(l,u,f){f=f||100;var g=l.prototype[u],h=u+"Timeout";l.prototype[u]=function(){var y=this[h];clearTimeout(y);var d=arguments,b=this;this[h]=setTimeout(function(){g.apply(b,d),delete b[h]},f)}},n.docReady=function(l){var u=document.readyState;u=="complete"||u=="interactive"?setTimeout(l):document.addEventListener("DOMContentLoaded",l)},n.toDashed=function(l){return l.replace(/(.)([A-Z])/g,function(u,f,g){return f+"-"+g}).toLowerCase()};var s=t.console;return n.htmlInit=function(l,u){n.docReady(function(){var f=n.toDashed(u),g="data-"+f,h=document.querySelectorAll("["+g+"]"),y=document.querySelectorAll(".js-"+f),d=n.makeArray(h).concat(n.makeArray(y)),b=g+"-options",v=t.jQuery;d.forEach(function(c){var i=c.getAttribute(g)||c.getAttribute(b),o;try{o=i&&JSON.parse(i)}catch(m){s&&s.error("Error parsing "+g+" on "+c.className+": "+m);return}var p=new l(c,o);v&&v.data(c,u,p)})})},n})});var Tt=I((Ie,rt)=>{(function(e,t){typeof define=="function"&&define.amd?define(["ev-emitter/ev-emitter","get-size/get-size"],t):typeof rt=="object"&&rt.exports?rt.exports=t(ct(),tt()):(e.Outlayer={},e.Outlayer.Item=t(e.EvEmitter,e.getSize))})(window,function(t,r){"use strict";function n(c){for(var i in c)return!1;return i=null,!0}var a=document.documentElement.style,s=typeof a.transition=="string"?"transition":"WebkitTransition",l=typeof a.transform=="string"?"transform":"WebkitTransform",u={WebkitTransition:"webkitTransitionEnd",transition:"transitionend"}[s],f={transform:l,transition:s,transitionDuration:s+"Duration",transitionProperty:s+"Property",transitionDelay:s+"Delay"};function g(c,i){c&&(this.element=c,this.layout=i,this.position={x:0,y:0},this._create())}var h=g.prototype=Object.create(t.prototype);h.constructor=g,h._create=function(){this._transn={ingProperties:{},clean:{},onEnd:{}},this.css({position:"absolute"})},h.handleEvent=function(c){var i="on"+c.type;this[i]&&this[i](c)},h.getSize=function(){this.size=r(this.element)},h.css=function(c){var i=this.element.style;for(var o in c){var p=f[o]||o;i[p]=c[o]}},h.getPosition=function(){var c=getComputedStyle(this.element),i=this.layout._getOption("originLeft"),o=this.layout._getOption("originTop"),p=c[i?"left":"right"],m=c[o?"top":"bottom"],x=parseFloat(p),k=parseFloat(m),w=this.layout.size;p.indexOf("%")!=-1&&(x=x/100*w.width),m.indexOf("%")!=-1&&(k=k/100*w.height),x=isNaN(x)?0:x,k=isNaN(k)?0:k,x-=i?w.paddingLeft:w.paddingRight,k-=o?w.paddingTop:w.paddingBottom,this.position.x=x,this.position.y=k},h.layoutPosition=function(){var c=this.layout.size,i={},o=this.layout._getOption("originLeft"),p=this.layout._getOption("originTop"),m=o?"paddingLeft":"paddingRight",x=o?"left":"right",k=o?"right":"left",w=this.position.x+c[m];i[x]=this.getXValue(w),i[k]="";var B=p?"paddingTop":"paddingBottom",N=p?"top":"bottom",q=p?"bottom":"top",j=this.position.y+c[B];i[N]=this.getYValue(j),i[q]="",this.css(i),this.emitEvent("layout",[this])},h.getXValue=function(c){var i=this.layout._getOption("horizontal");return this.layout.options.percentPosition&&!i?c/this.layout.size.width*100+"%":c+"px"},h.getYValue=function(c){var i=this.layout._getOption("horizontal");return this.layout.options.percentPosition&&i?c/this.layout.size.height*100+"%":c+"px"},h._transitionTo=function(c,i){this.getPosition();var o=this.position.x,p=this.position.y,m=c==this.position.x&&i==this.position.y;if(this.setPosition(c,i),m&&!this.isTransitioning){this.layoutPosition();return}var x=c-o,k=i-p,w={};w.transform=this.getTranslate(x,k),this.transition({to:w,onTransitionEnd:{transform:this.layoutPosition},isCleaning:!0})},h.getTranslate=function(c,i){var o=this.layout._getOption("originLeft"),p=this.layout._getOption("originTop");return c=o?c:-c,i=p?i:-i,"translate3d("+c+"px, "+i+"px, 0)"},h.goTo=function(c,i){this.setPosition(c,i),this.layoutPosition()},h.moveTo=h._transitionTo,h.setPosition=function(c,i){this.position.x=parseFloat(c),this.position.y=parseFloat(i)},h._nonTransition=function(c){this.css(c.to),c.isCleaning&&this._removeStyles(c.to);for(var i in c.onTransitionEnd)c.onTransitionEnd[i].call(this)},h.transition=function(c){if(!parseFloat(this.layout.options.transitionDuration)){this._nonTransition(c);return}var i=this._transn;for(var o in c.onTransitionEnd)i.onEnd[o]=c.onTransitionEnd[o];for(o in c.to)i.ingProperties[o]=!0,c.isCleaning&&(i.clean[o]=!0);if(c.from){this.css(c.from);var p=this.element.offsetHeight;p=null}this.enableTransition(c.to),this.css(c.to),this.isTransitioning=!0};function y(c){return c.replace(/([A-Z])/g,function(i){return"-"+i.toLowerCase()})}var d="opacity,"+y(l);h.enableTransition=function(){if(!this.isTransitioning){var c=this.layout.options.transitionDuration;c=typeof c=="number"?c+"ms":c,this.css({transitionProperty:d,transitionDuration:c,transitionDelay:this.staggerDelay||0}),this.element.addEventListener(u,this,!1)}},h.onwebkitTransitionEnd=function(c){this.ontransitionend(c)},h.onotransitionend=function(c){this.ontransitionend(c)};var b={"-webkit-transform":"transform"};h.ontransitionend=function(c){if(c.target===this.element){var i=this._transn,o=b[c.propertyName]||c.propertyName;if(delete i.ingProperties[o],n(i.ingProperties)&&this.disableTransition(),o in i.clean&&(this.element.style[c.propertyName]="",delete i.clean[o]),o in i.onEnd){var p=i.onEnd[o];p.call(this),delete i.onEnd[o]}this.emitEvent("transitionEnd",[this])}},h.disableTransition=function(){this.removeTransitionStyles(),this.element.removeEventListener(u,this,!1),this.isTransitioning=!1},h._removeStyles=function(c){var i={};for(var o in c)i[o]="";this.css(i)};var v={transitionProperty:"",transitionDuration:"",transitionDelay:""};return h.removeTransitionStyles=function(){this.css(v)},h.stagger=function(c){c=isNaN(c)?0:c,this.staggerDelay=c+"ms"},h.removeElem=function(){this.element.parentNode.removeChild(this.element),this.css({display:""}),this.emitEvent("remove",[this])},h.remove=function(){if(!s||!parseFloat(this.layout.options.transitionDuration)){this.removeElem();return}this.once("transitionEnd",function(){this.removeElem()}),this.hide()},h.reveal=function(){delete this.isHidden,this.css({display:""});var c=this.layout.options,i={},o=this.getHideRevealTransitionEndProperty("visibleStyle");i[o]=this.onRevealTransitionEnd,this.transition({from:c.hiddenStyle,to:c.visibleStyle,isCleaning:!0,onTransitionEnd:i})},h.onRevealTransitionEnd=function(){this.isHidden||this.emitEvent("reveal")},h.getHideRevealTransitionEndProperty=function(c){var i=this.layout.options[c];if(i.opacity)return"opacity";for(var o in i)return o},h.hide=function(){this.isHidden=!0,this.css({display:""});var c=this.layout.options,i={},o=this.getHideRevealTransitionEndProperty("hiddenStyle");i[o]=this.onHideTransitionEnd,this.transition({from:c.visibleStyle,to:c.hiddenStyle,isCleaning:!0,onTransitionEnd:i})},h.onHideTransitionEnd=function(){this.isHidden&&(this.css({display:"none"}),this.emitEvent("hide"))},h.destroy=function(){this.css({position:"",left:"",right:"",top:"",bottom:"",transition:"",transform:""})},g})});var Ct=I(($e,nt)=>{(function(e,t){"use strict";typeof define=="function"&&define.amd?define(["ev-emitter/ev-emitter","get-size/get-size","fizzy-ui-utils/utils","./item"],function(r,n,a,s){return t(e,r,n,a,s)}):typeof nt=="object"&&nt.exports?nt.exports=t(e,ct(),tt(),Lt(),Tt()):e.Outlayer=t(e,e.EvEmitter,e.getSize,e.fizzyUIUtils,e.Outlayer.Item)})(window,function(t,r,n,a,s){"use strict";var l=t.console,u=t.jQuery,f=function(){},g=0,h={};function y(i,o){var p=a.getQueryElement(i);if(!p){l&&l.error("Bad element for "+this.constructor.namespace+": "+(p||i));return}this.element=p,u&&(this.$element=u(this.element)),this.options=a.extend({},this.constructor.defaults),this.option(o);var m=++g;this.element.outlayerGUID=m,h[m]=this,this._create();var x=this._getOption("initLayout");x&&this.layout()}y.namespace="outlayer",y.Item=s,y.defaults={containerStyle:{position:"relative"},initLayout:!0,originLeft:!0,originTop:!0,resize:!0,resizeContainer:!0,transitionDuration:"0.4s",hiddenStyle:{opacity:0,transform:"scale(0.001)"},visibleStyle:{opacity:1,transform:"scale(1)"}};var d=y.prototype;a.extend(d,r.prototype),d.option=function(i){a.extend(this.options,i)},d._getOption=function(i){var o=this.constructor.compatOptions[i];return o&&this.options[o]!==void 0?this.options[o]:this.options[i]},y.compatOptions={initLayout:"isInitLayout",horizontal:"isHorizontal",layoutInstant:"isLayoutInstant",originLeft:"isOriginLeft",originTop:"isOriginTop",resize:"isResizeBound",resizeContainer:"isResizingContainer"},d._create=function(){this.reloadItems(),this.stamps=[],this.stamp(this.options.stamp),a.extend(this.element.style,this.options.containerStyle);var i=this._getOption("resize");i&&this.bindResize()},d.reloadItems=function(){this.items=this._itemize(this.element.children)},d._itemize=function(i){for(var o=this._filterFindItemElements(i),p=this.constructor.Item,m=[],x=0;x<o.length;x++){var k=o[x],w=new p(k,this);m.push(w)}return m},d._filterFindItemElements=function(i){return a.filterFindElements(i,this.options.itemSelector)},d.getItemElements=function(){return this.items.map(function(i){return i.element})},d.layout=function(){this._resetLayout(),this._manageStamps();var i=this._getOption("layoutInstant"),o=i!==void 0?i:!this._isLayoutInited;this.layoutItems(this.items,o),this._isLayoutInited=!0},d._init=d.layout,d._resetLayout=function(){this.getSize()},d.getSize=function(){this.size=n(this.element)},d._getMeasurement=function(i,o){var p=this.options[i],m;p?(typeof p=="string"?m=this.element.querySelector(p):p instanceof HTMLElement&&(m=p),this[i]=m?n(m)[o]:p):this[i]=0},d.layoutItems=function(i,o){i=this._getItemsForLayout(i),this._layoutItems(i,o),this._postLayout()},d._getItemsForLayout=function(i){return i.filter(function(o){return!o.isIgnored})},d._layoutItems=function(i,o){if(this._emitCompleteOnItems("layout",i),!(!i||!i.length)){var p=[];i.forEach(function(m){var x=this._getItemLayoutPosition(m);x.item=m,x.isInstant=o||m.isLayoutInstant,p.push(x)},this),this._processLayoutQueue(p)}},d._getItemLayoutPosition=function(){return{x:0,y:0}},d._processLayoutQueue=function(i){this.updateStagger(),i.forEach(function(o,p){this._positionItem(o.item,o.x,o.y,o.isInstant,p)},this)},d.updateStagger=function(){var i=this.options.stagger;if(i==null){this.stagger=0;return}return this.stagger=c(i),this.stagger},d._positionItem=function(i,o,p,m,x){m?i.goTo(o,p):(i.stagger(x*this.stagger),i.moveTo(o,p))},d._postLayout=function(){this.resizeContainer()},d.resizeContainer=function(){var i=this._getOption("resizeContainer");if(i){var o=this._getContainerSize();o&&(this._setContainerMeasure(o.width,!0),this._setContainerMeasure(o.height,!1))}},d._getContainerSize=f,d._setContainerMeasure=function(i,o){if(i!==void 0){var p=this.size;p.isBorderBox&&(i+=o?p.paddingLeft+p.paddingRight+p.borderLeftWidth+p.borderRightWidth:p.paddingBottom+p.paddingTop+p.borderTopWidth+p.borderBottomWidth),i=Math.max(i,0),this.element.style[o?"width":"height"]=i+"px"}},d._emitCompleteOnItems=function(i,o){var p=this;function m(){p.dispatchEvent(i+"Complete",null,[o])}var x=o.length;if(!o||!x){m();return}var k=0;function w(){k++,k==x&&m()}o.forEach(function(B){B.once(i,w)})},d.dispatchEvent=function(i,o,p){var m=o?[o].concat(p):p;if(this.emitEvent(i,m),u)if(this.$element=this.$element||u(this.element),o){var x=u.Event(o);x.type=i,this.$element.trigger(x,p)}else this.$element.trigger(i,p)},d.ignore=function(i){var o=this.getItem(i);o&&(o.isIgnored=!0)},d.unignore=function(i){var o=this.getItem(i);o&&delete o.isIgnored},d.stamp=function(i){i=this._find(i),i&&(this.stamps=this.stamps.concat(i),i.forEach(this.ignore,this))},d.unstamp=function(i){i=this._find(i),i&&i.forEach(function(o){a.removeFrom(this.stamps,o),this.unignore(o)},this)},d._find=function(i){if(i)return typeof i=="string"&&(i=this.element.querySelectorAll(i)),i=a.makeArray(i),i},d._manageStamps=function(){!this.stamps||!this.stamps.length||(this._getBoundingRect(),this.stamps.forEach(this._manageStamp,this))},d._getBoundingRect=function(){var i=this.element.getBoundingClientRect(),o=this.size;this._boundingRect={left:i.left+o.paddingLeft+o.borderLeftWidth,top:i.top+o.paddingTop+o.borderTopWidth,right:i.right-(o.paddingRight+o.borderRightWidth),bottom:i.bottom-(o.paddingBottom+o.borderBottomWidth)}},d._manageStamp=f,d._getElementOffset=function(i){var o=i.getBoundingClientRect(),p=this._boundingRect,m=n(i),x={left:o.left-p.left-m.marginLeft,top:o.top-p.top-m.marginTop,right:p.right-o.right-m.marginRight,bottom:p.bottom-o.bottom-m.marginBottom};return x},d.handleEvent=a.handleEvent,d.bindResize=function(){t.addEventListener("resize",this),this.isResizeBound=!0},d.unbindResize=function(){t.removeEventListener("resize",this),this.isResizeBound=!1},d.onresize=function(){this.resize()},a.debounceMethod(y,"onresize",100),d.resize=function(){!this.isResizeBound||!this.needsResizeLayout()||this.layout()},d.needsResizeLayout=function(){var i=n(this.element),o=this.size&&i;return o&&i.innerWidth!==this.size.innerWidth},d.addItems=function(i){var o=this._itemize(i);return o.length&&(this.items=this.items.concat(o)),o},d.appended=function(i){var o=this.addItems(i);o.length&&(this.layoutItems(o,!0),this.reveal(o))},d.prepended=function(i){var o=this._itemize(i);if(o.length){var p=this.items.slice(0);this.items=o.concat(p),this._resetLayout(),this._manageStamps(),this.layoutItems(o,!0),this.reveal(o),this.layoutItems(p)}},d.reveal=function(i){if(this._emitCompleteOnItems("reveal",i),!(!i||!i.length)){var o=this.updateStagger();i.forEach(function(p,m){p.stagger(m*o),p.reveal()})}},d.hide=function(i){if(this._emitCompleteOnItems("hide",i),!(!i||!i.length)){var o=this.updateStagger();i.forEach(function(p,m){p.stagger(m*o),p.hide()})}},d.revealItemElements=function(i){var o=this.getItems(i);this.reveal(o)},d.hideItemElements=function(i){var o=this.getItems(i);this.hide(o)},d.getItem=function(i){for(var o=0;o<this.items.length;o++){var p=this.items[o];if(p.element==i)return p}},d.getItems=function(i){i=a.makeArray(i);var o=[];return i.forEach(function(p){var m=this.getItem(p);m&&o.push(m)},this),o},d.remove=function(i){var o=this.getItems(i);this._emitCompleteOnItems("remove",o),!(!o||!o.length)&&o.forEach(function(p){p.remove(),a.removeFrom(this.items,p)},this)},d.destroy=function(){var i=this.element.style;i.height="",i.position="",i.width="",this.items.forEach(function(p){p.destroy()}),this.unbindResize();var o=this.element.outlayerGUID;delete h[o],delete this.element.outlayerGUID,u&&u.removeData(this.element,this.constructor.namespace)},y.data=function(i){i=a.getQueryElement(i);var o=i&&i.outlayerGUID;return o&&h[o]},y.create=function(i,o){var p=b(y);return p.defaults=a.extend({},y.defaults),a.extend(p.defaults,o),p.compatOptions=a.extend({},y.compatOptions),p.namespace=i,p.data=y.data,p.Item=b(s),a.htmlInit(p,i),u&&u.bridget&&u.bridget(i,p),p};function b(i){function o(){i.apply(this,arguments)}return o.prototype=Object.create(i.prototype),o.prototype.constructor=o,o}var v={ms:1,s:1e3};function c(i){if(typeof i=="number")return i;var o=i.match(/(^\d*\.?\d*)(\w*)/),p=o&&o[1],m=o&&o[2];if(!p.length)return 0;p=parseFloat(p);var x=v[m]||1;return p*x}return y.Item=s,y})});var zt=I((Me,ot)=>{(function(e,t){typeof define=="function"&&define.amd?define(["outlayer/outlayer","get-size/get-size"],t):typeof ot=="object"&&ot.exports?ot.exports=t(Ct(),tt()):e.Masonry=t(e.Outlayer,e.getSize)})(window,function(t,r){"use strict";var n=t.create("masonry");n.compatOptions.fitWidth="isFitWidth";var a=n.prototype;return a._resetLayout=function(){this.getSize(),this._getMeasurement("columnWidth","outerWidth"),this._getMeasurement("gutter","outerWidth"),this.measureColumns(),this.colYs=[];for(var s=0;s<this.cols;s++)this.colYs.push(0);this.maxY=0,this.horizontalColIndex=0},a.measureColumns=function(){if(this.getContainerWidth(),!this.columnWidth){var s=this.items[0],l=s&&s.element;this.columnWidth=l&&r(l).outerWidth||this.containerWidth}var u=this.columnWidth+=this.gutter,f=this.containerWidth+this.gutter,g=f/u,h=u-f%u,y=h&&h<1?"round":"floor";g=Math[y](g),this.cols=Math.max(g,1)},a.getContainerWidth=function(){var s=this._getOption("fitWidth"),l=s?this.element.parentNode:this.element,u=r(l);this.containerWidth=u&&u.innerWidth},a._getItemLayoutPosition=function(s){s.getSize();var l=s.size.outerWidth%this.columnWidth,u=l&&l<1?"round":"ceil",f=Math[u](s.size.outerWidth/this.columnWidth);f=Math.min(f,this.cols);for(var g=this.options.horizontalOrder?"_getHorizontalColPosition":"_getTopColPosition",h=this[g](f,s),y={x:this.columnWidth*h.col,y:h.y},d=h.y+s.size.outerHeight,b=f+h.col,v=h.col;v<b;v++)this.colYs[v]=d;return y},a._getTopColPosition=function(s){var l=this._getTopColGroup(s),u=Math.min.apply(Math,l);return{col:l.indexOf(u),y:u}},a._getTopColGroup=function(s){if(s<2)return this.colYs;for(var l=[],u=this.cols+1-s,f=0;f<u;f++)l[f]=this._getColGroupY(f,s);return l},a._getColGroupY=function(s,l){if(l<2)return this.colYs[s];var u=this.colYs.slice(s,s+l);return Math.max.apply(Math,u)},a._getHorizontalColPosition=function(s,l){var u=this.horizontalColIndex%this.cols,f=s>1&&u+s>this.cols;u=f?0:u;var g=l.size.outerWidth&&l.size.outerHeight;return this.horizontalColIndex=g?u+s:this.horizontalColIndex,{col:u,y:this._getColGroupY(u,s)}},a._manageStamp=function(s){var l=r(s),u=this._getElementOffset(s),f=this._getOption("originLeft"),g=f?u.left:u.right,h=g+l.outerWidth,y=Math.floor(g/this.columnWidth);y=Math.max(0,y);var d=Math.floor(h/this.columnWidth);d-=h%this.columnWidth?0:1,d=Math.min(this.cols-1,d);for(var b=this._getOption("originTop"),v=(b?u.top:u.bottom)+l.outerHeight,c=y;c<=d;c++)this.colYs[c]=Math.max(v,this.colYs[c])},a._getContainerSize=function(){this.maxY=Math.max.apply(Math,this.colYs);var s={height:this.maxY};return this._getOption("fitWidth")&&(s.width=this._getContainerFitWidth()),s},a._getContainerFitWidth=function(){for(var s=0,l=this.cols;--l&&this.colYs[l]===0;)s++;return(this.cols-s)*this.columnWidth-this.gutter},a.needsResizeLayout=function(){var s=this.containerWidth;return this.getContainerWidth(),s!=this.containerWidth},n})});var G="pixivutils:settings:v1",U={cols:0,quality:"large",bookmarkPrivate:!1,autoOpenExtra:!1};function Xt(){try{if(typeof GM_getValue=="function"){let e=GM_getValue(G,null);if(e!=null)return e}}catch{}try{return localStorage.getItem(G)}catch{}return null}function Qt(e){try{if(typeof GM_setValue=="function"){GM_setValue(G,e);return}}catch{}try{localStorage.setItem(G,e)}catch{}}function Zt(){let e=Xt(),t={...U};if(!e)return t;try{let r=typeof e=="string"?JSON.parse(e):e;for(let n of Object.keys(U))r&&typeof r[n]==typeof U[n]&&(t[n]=r[n])}catch{}return t}var _=Zt(),lt=new Set,mt=null;function H(e,t){if(!(!(e in U)||_[e]===t)){_[e]=t,clearTimeout(mt),mt=setTimeout(()=>Qt(JSON.stringify(_)),250);for(let r of lt)r(e,t)}}function vt(e){return lt.add(e),()=>lt.delete(e)}var yt="https://www.pixiv.net",Y=class extends Error{};async function L(e,{method:t="GET",headers:r={},body:n,raw:a=!1,signal:s}={}){t!=="GET"&&(r={...r,"x-csrf-token":await ee()});let l=await fetch(e.startsWith("http")?e:yt+e,{method:t,headers:r,body:n,signal:s,credentials:"same-origin"}),u=null;try{u=await l.json()}catch{}if(!l.ok||!u||u.error)throw t!=="GET"&&(l.status===400||l.status===403)&&(C=null),new Y(u?.message||`HTTP ${l.status}`);return a?u:u.body}var C=null,ut=null,bt=/\\?"token\\?"\s*:\s*\\?"([0-9a-f]{32})/;function te(){try{let e=document.querySelector("meta#meta-global-data");if(e){let t=JSON.parse(e.getAttribute("content"))?.token;if(t)return t}}catch{}try{let e=document.getElementById("__NEXT_DATA__");if(e){let r=JSON.parse(e.textContent)?.props?.pageProps?.serverSerializedPreloadedState,n=r&&JSON.parse(r)?.api?.token;if(n)return n;let a=e.textContent.match(bt);if(a)return a[1]}}catch{}return null}async function ee(){if(C||(C=te(),C))return C;if(ut??=fetch(yt+"/",{credentials:"same-origin"}).then(e=>e.text()).then(e=>e.match(bt)?.[1]||null).finally(()=>{ut=null}),C=await ut,!C)throw new Y("Could not find the CSRF token. Are you logged in?");return C}async function ie(e){let t=await L("/ajax/illusts/bookmarks/add",{method:"POST",headers:{"Content-Type":"application/json; charset=utf-8"},body:JSON.stringify({illust_id:String(e),restrict:_.bookmarkPrivate?1:0,comment:"",tags:[]})});return t?.last_bookmark_id?String(t.last_bookmark_id):null}async function re(e,t){!t&&(t=(await L(`/ajax/illust/${e}?lang=en`))?.bookmarkData?.id,!t)||await L("/ajax/illusts/bookmarks/delete",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded; charset=utf-8"},body:`bookmark_id=${encodeURIComponent(t)}`})}async function xt(e){e.bookmarked?(await re(e.id,e.bookmarkId),e.bookmarked=!1,e.bookmarkId=null):(e.bookmarkId=await ie(e.id),e.bookmarked=!0)}var M=new Map;function A(e){let t=M.get(e);return t||(t=L(`/ajax/illust/${e}/pages?lang=en`).then(r=>r.map(n=>({regular:n.urls.regular,original:n.urls.original,width:n.width,height:n.height}))),t.catch(()=>M.delete(e)),M.set(e,t),M.size>300&&M.delete(M.keys().next().value)),t}var wt="https://i.pximg.net",ne=/\/img-master\/img\/(.+?)_(?:square|master|custom)1200\.\w+/;function _t(e){return e?.match(ne)?.[1]||null}function dt(e){return e.base?_.quality==="small"?`${wt}/c/480x960/img-master/img/${e.base}_master1200.jpg`:R(e):e.rawThumb}function R(e){return e.base?`${wt}/img-master/img/${e.base}_master1200.jpg`:e.rawThumb}function V(e){let t=e.urls?.["1200x1200"]||e.urls?.["540x540"]||e.url;return{id:String(e.id),title:e.title||"",userId:String(e.userId||""),userName:e.userName||"",width:e.width||1,height:e.height||1,pageCount:e.pageCount||1,bookmarked:!!e.bookmarkData,bookmarkId:e.bookmarkData?.id?String(e.bookmarkData.id):null,r18:e.xRestrict>0,base:_t(t),rawThumb:t}}function oe(e,t){return{id:String(e.illust_id),title:e.title||"",userId:String(e.user_id||""),userName:e.user_name||"",width:e.width||1,height:e.height||1,pageCount:Number(e.illust_page_count)||1,bookmarked:!!e.is_bookmarked,bookmarkId:null,r18:t,base:_t(e.url),rawThumb:e.url}}var K=e=>e&&e.id&&!e.isAdContainer;function se(e){let t=0,r=!1;return{async next(){if(r)return null;t++;let n=await L(`/ajax/follow_latest/illust?p=${t}&mode=${e}&lang=en`),a=(n.thumbnails?.illust||[]).filter(K).map(V);return(!a.length||n.page?.isLastPage)&&(r=!0),a}}}function ae(e){return{async next(){return((await L(`/ajax/discovery/artworks?mode=${e}&limit=60&lang=en`)).thumbnails?.illust||[]).filter(K).map(V)}}}function le(e){let t=0,r=!1;return{async next(){if(r)return null;t++;let n=new URLSearchParams(e);n.set("format","json"),n.set("p",String(t));let a=await L(`/ranking.php?${n}`,{raw:!0}),s=e.get("mode").endsWith("_r18"),l=(a.contents||[]).map(u=>oe(u,s));return(!a.next||!l.length)&&(r=!0),l}}}function ue(e,t){let r=0,n=!1;return{async next(){if(n)return null;r++;let a=new URLSearchParams({word:e,order:t.get("order")||"date_d",mode:t.get("mode")||"all",p:String(r),s_mode:t.get("s_mode")||"s_tag",type:"all",lang:"en"}),s=await L(`/ajax/search/artworks/${encodeURIComponent(e)}?${a}`),l=s.illustManga?.data||[],u=l.filter(K).map(V),f=s.illustManga?.lastPage||1;return(r>=f||!l.length)&&(n=!0),u}}}function de(e,t){let r=null,n=0,a=48;return{async next(){if(!r){let g=await L(`/ajax/user/${e}/profile/all?lang=en`);r=[...t!=="manga"?Object.keys(g.illusts||{}):[],...t!=="illustrations"?Object.keys(g.manga||{}):[]].sort((y,d)=>Number(d)-Number(y))}if(n>=r.length)return null;let s=r.slice(n,n+a);n+=a;let l=s.map(g=>`ids[]=${g}`).join("&"),f=(await L(`/ajax/user/${e}/profile/illusts?${l}&work_category=illustManga&is_first_page=0&lang=en`)).works||{};return s.map(g=>f[g]).filter(K).map(V)}}}var ce=/^\/(?:en|ja|ko|zh|zh-tw)(?=\/)/;function J(e=location.href){let t=new URL(e,location.origin),r=t.pathname.replace(ce,""),n=t.searchParams,a;if(r==="/bookmark_new_illust.php"||r==="/bookmark_new_illust_r18.php"){let s=r.includes("r18")?"r18":"all";return{key:`following:${s}`,label:s==="r18"?"Following R-18":"Following",auto:!0,url:r,create:()=>se(s)}}if(r==="/discovery"){let s=n.get("mode")||"all";return{key:`discovery:${s}`,label:`Discovery ${kt(s)}`.trim(),auto:!0,url:s==="all"?"/discovery":`/discovery?mode=${s}`,create:()=>ae(s)}}if(r==="/ranking.php"){let s=new URLSearchParams;s.set("mode",n.get("mode")||"daily");for(let l of["content","date"])n.get(l)&&s.set(l,n.get(l));return{key:`ranking:${s}`,label:`Ranking ${s.get("mode").replace("_r18"," R-18")}${s.get("content")?` (${s.get("content")})`:""}`,auto:!1,url:`/ranking.php?${s}`,create:()=>le(s)}}if(a=r.match(/^\/tags\/([^/]+)(?:\/(artworks|illustrations|manga))?\/?$/)){let s=decodeURIComponent(a[1]),l=new URLSearchParams;for(let u of["order","mode","s_mode"])n.get(u)&&l.set(u,n.get(u));return{key:`tag:${s}:${l}`,label:`#${s}${l.get("mode")&&l.get("mode")!=="all"?` ${kt(l.get("mode"))}`:""}`,auto:!1,url:`/tags/${encodeURIComponent(s)}/artworks${l.size?`?${l}`:""}`,create:()=>ue(s,l)}}if(a=r.match(/^\/users\/(\d+)(?:\/(artworks|illustrations|manga))?\/?$/)){let[,s,l="artworks"]=a;return{key:`user:${s}:${l}`,label:`User ${s}`,auto:!1,url:`/users/${s}/${l}`,create:()=>de(s,l)}}return null}function kt(e){return e==="r18"?"R-18":e==="safe"?"Safe":""}var X=[{label:"Following",url:"/bookmark_new_illust.php"},{label:"Following R-18",url:"/bookmark_new_illust_r18.php"},{label:"Discovery",url:"/discovery"},{label:"Discovery Safe",url:"/discovery?mode=safe"},{label:"Discovery R-18",url:"/discovery?mode=r18"},{label:"Ranking daily",url:"/ranking.php?mode=daily"},{label:"Ranking weekly",url:"/ranking.php?mode=weekly"},{label:"Ranking monthly",url:"/ranking.php?mode=monthly"},{label:"Ranking daily R-18",url:"/ranking.php?mode=daily_r18"},{label:"Ranking weekly R-18",url:"/ranking.php?mode=weekly_r18"}];var Rt=Jt(zt());var Re=new DOMParser;function E(e){let t=document.createElement("div");return t.innerHTML=e,t.firstElementChild}function z(e){return new Option(e).innerHTML}var S={heart:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',close:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',external:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',grid:'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z" fill="currentColor"/></svg>',back:'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',pages:'<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M8 3h11a2 2 0 0 1 2 2v11h-2V5H8zM3 8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor"/></svg>'},F=null;function O(e,t="info",r=3200){(!F||!F.isConnected)&&(F=E('<div class="pu--toasts" role="status" aria-live="polite"></div>'),document.body.appendChild(F));let n=document.createElement("div");n.className=`pu--toast ${t}`,n.textContent=e,F.appendChild(n),setTimeout(()=>{n.classList.add("out"),setTimeout(()=>n.remove(),250)},r)}var pe=[["Grid",[["Arrows","Move selection"],["J / K","Next / previous work"],["Enter / Space","Open viewer"],["B","Bookmark"],["E","Expand pages inline"],["O","Open on pixiv"],["G","Toggle grid / pixiv"],["?","This help"]]],["Viewer",[["Left / Right, A / D, wheel","Previous / next page"],["Up / Down, W / S","Previous / next work"],["Home / End","First / last page"],["B","Bookmark"],["O","Toggle original quality"],["F","Toggle fit width"],["P","Open on pixiv"],["Esc","Close"]]]],$=null;function W(e){if(!(e??!($&&$.isConnected))){$?.remove();return}$=E(`
    <div class="pu--help" role="dialog" aria-label="Keyboard shortcuts">
      <div class="pu--help-card">
        <h2>Keyboard shortcuts</h2>
        ${pe.map(([r,n])=>`
          <h3>${r}</h3>
          <dl>${n.map(([a,s])=>`<dt><kbd>${a}</kbd></dt><dd>${s}</dd>`).join("")}</dl>
        `).join("")}
      </div>
    </div>
  `),$.addEventListener("click",()=>W(!1)),document.body.appendChild($)}function Ot(){return!!$?.isConnected}function It(e){let t=e.route,n=X.some(d=>d.url===t.url)?X:[{label:t.label,url:t.url},...X],a=E(`
    <header class="pu--toolbar">
      <button type="button" class="pu--btn pu-back" title="Back to pixiv (G)">${S.back}<span>pixiv</span></button>
      <select class="pu--select pu-feed" title="Feed" aria-label="Feed">
        ${n.map(d=>`<option value="${z(d.url)}"${d.url===t.url?" selected":""}>${z(d.label)}</option>`).join("")}
      </select>
      <span class="pu--status"></span>
      <span class="pu--spacer"></span>
      <label class="pu--field" title="Columns">
        <span>Columns</span>
        <select class="pu--select pu-cols">
          <option value="0">Auto</option>
          ${[2,3,4,5,6,7,8].map(d=>`<option value="${d}">${d}</option>`).join("")}
        </select>
      </label>
      <details class="pu--settings">
        <summary class="pu--btn">Settings</summary>
        <div class="pu--settings-panel">
          <label class="pu--field">
            <span>Thumbnail quality</span>
            <select class="pu--select pu-quality">
              <option value="small">Small (480px, faster)</option>
              <option value="large">Large (1200px)</option>
            </select>
          </label>
          <label class="pu--check"><input type="checkbox" class="pu-private"> Bookmark as private</label>
          <label class="pu--check"><input type="checkbox" class="pu-autoopen"> Open grid automatically on ranking, tag and user pages</label>
        </div>
      </details>
      <button type="button" class="pu--btn pu-help" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">?</button>
    </header>
  `),s=d=>a.querySelector(d),l=s(".pu--status"),u=s(".pu-cols"),f=s(".pu-quality"),g=s(".pu-private"),h=s(".pu-autoopen");u.value=String(_.cols),f.value=_.quality,g.checked=_.bookmarkPrivate,h.checked=_.autoOpenExtra,s(".pu-back").addEventListener("click",()=>e.exit()),s(".pu-help").addEventListener("click",()=>W()),s(".pu-feed").addEventListener("change",d=>e.navigate(d.target.value)),u.addEventListener("change",()=>H("cols",Number(u.value))),f.addEventListener("change",()=>H("quality",f.value)),g.addEventListener("change",()=>H("bookmarkPrivate",g.checked)),h.addEventListener("change",()=>H("autoOpenExtra",h.checked));let y=s(".pu--settings");return e.root.addEventListener("click",d=>{y.open&&!y.contains(d.target)&&(y.open=!1)}),{el:a,update(){let b=`${e.items.length} works`;e.loading?b+=", loading":e.error?b+=", error":e.done&&(b+=", end"),l.textContent=b}}}var st=class{constructor(t){this.grid=t,this.isOpen=!1,this.index=-1,this.page=0,this.pages=null,this.original=!1,this.fitWidth=!1,this._token=0,this._preloads=[],this._wheelAt=0,this.el=E(`
      <div class="pu--viewer" hidden>
        <div class="pu--viewer-stage">
          <img class="pu--viewer-img" alt="">
        </div>
        <span class="pu--spinner pu--viewer-spinner"></span>
        <button type="button" class="pu--viewer-nav prev" aria-label="Previous">${S.back}</button>
        <button type="button" class="pu--viewer-nav next" aria-label="Next">${S.back}</button>
        <div class="pu--viewer-bar">
          <span class="pu--viewer-counter"></span>
          <div class="pu--viewer-meta">
            <a class="pu--viewer-title" target="_blank" rel="noopener"></a>
            <a class="pu--viewer-user" target="_blank" rel="noopener"></a>
          </div>
          <span class="pu--spacer"></span>
          <button type="button" class="pu--btn pu-heart" title="Bookmark (B)" aria-label="Bookmark">${S.heart}</button>
          <button type="button" class="pu--btn pu-orig" title="Original quality (O)">Original</button>
          <button type="button" class="pu--btn pu-fit" title="Fit width (F)">Fit width</button>
          <a class="pu--btn pu-open" target="_blank" rel="noopener" title="Open on pixiv (P)">${S.external}</a>
          <button type="button" class="pu--btn pu-close" title="Close (Esc)" aria-label="Close">${S.close}</button>
        </div>
      </div>
    `);let r=n=>this.el.querySelector(n);this.stage=r(".pu--viewer-stage"),this.img=r(".pu--viewer-img"),this.counter=r(".pu--viewer-counter"),this.title=r(".pu--viewer-title"),this.user=r(".pu--viewer-user"),this.heart=r(".pu-heart"),this.origBtn=r(".pu-orig"),this.fitBtn=r(".pu-fit"),this.openLink=r(".pu-open"),this.img.addEventListener("load",()=>this.el.classList.remove("loading")),this.img.addEventListener("error",()=>{this.el.classList.remove("loading"),this.img.getAttribute("src")&&O("Image failed to load","error")}),r(".prev").addEventListener("click",()=>this.step(-1)),r(".next").addEventListener("click",()=>this.step(1)),r(".pu-close").addEventListener("click",()=>this.close()),this.heart.addEventListener("click",()=>this.bookmark()),this.origBtn.addEventListener("click",()=>this.toggleOriginal()),this.fitBtn.addEventListener("click",()=>this.toggleFit()),this.stage.addEventListener("click",n=>{n.target===this.stage&&this.close()}),this.el.addEventListener("wheel",n=>this._onWheel(n),{passive:!1})}get illust(){return this.grid.items[this.index]}open(t,r=0){t<0||(this.isOpen=!0,this.el.hidden=!1,this.show(t,r))}close(){if(!this.isOpen)return;this.isOpen=!1,this.el.hidden=!0,this._token++,this.img.removeAttribute("src"),this._preloads=[];let t=this.illust;if(t){let r=this.grid.cardFor(t);r&&this.grid.select(r)}}async show(t,r){let n=this.grid.items[t];if(!n)return;let a=++this._token,s=t!==this.index;this.index=t,s&&(this.pages=null,this.stage.scrollTop=0),this._renderMeta(),this.grid.items.length-t<6&&this.grid.loadMore(),!this.pages&&r===0&&!this.original&&(this.page=0,this._setSrc(R(n)),this._renderCounter());try{this.pages??=await A(n.id)}catch(f){a===this._token&&O(`Could not load pages: ${f.message}`,"error");return}if(a!==this._token)return;let l=this.pages.length;this.page=r<0?l-1:Math.min(r,l-1);let u=this.pages[this.page];this._setSrc(this.original?u.original:u.regular),this._renderCounter(),this._preload()}step(t){if(!this.isOpen)return;let r=this.pages?.length??this.illust?.pageCount??1,n=this.page+t;n>=0&&n<r?this.show(this.index,n):this.work(t,t<0?-1:0)}work(t,r=0){let n=this.index+t;if(!(n<0)){if(n>=this.grid.items.length){this.grid.loadMore(),O(this.grid.done?"End of feed":"Loading more...");return}this.show(n,r)}}firstLast(t){let r=this.pages?.length??1;this.show(this.index,t?r-1:0)}bookmark(){let t=this.illust;t&&this.grid.bookmark(t)}toggleOriginal(){this.original=!this.original,this.origBtn.classList.toggle("on",this.original),this.show(this.index,this.page)}toggleFit(){this.fitWidth=!this.fitWidth,this.el.classList.toggle("fit-width",this.fitWidth),this.fitBtn.classList.toggle("on",this.fitWidth),this.stage.scrollTop=0}openOnPixiv(){let t=this.illust;t&&window.open(`/en/artworks/${t.id}`,"_blank","noopener")}handleKey(t){switch(t.key){case"Escape":return this.close(),!0;case"ArrowLeft":case"a":case"A":return this.step(-1),!0;case"ArrowRight":case"d":case"D":return this.step(1),!0;case"ArrowUp":case"w":case"W":return this.fitWidth&&this.stage.scrollTop>0&&t.key==="ArrowUp"?!1:(this.work(-1),!0);case"ArrowDown":case"s":case"S":return this.fitWidth&&t.key==="ArrowDown"&&this.stage.scrollTop+this.stage.clientHeight<this.stage.scrollHeight-2?!1:(this.work(1),!0);case"Home":return this.firstLast(!1),!0;case"End":return this.firstLast(!0),!0;case"b":case"B":return this.bookmark(),!0;case"o":case"O":return this.toggleOriginal(),!0;case"f":case"F":return this.toggleFit(),!0;case"p":case"P":return this.openOnPixiv(),!0;case" ":return this.step(t.shiftKey?-1:1),!0}return!1}_onWheel(t){if(this.fitWidth){let n=this.stage,a=n.scrollTop<=0,s=n.scrollTop+n.clientHeight>=n.scrollHeight-2;if(!(t.deltaY>0?s:a))return}t.preventDefault();let r=performance.now();r-this._wheelAt<220||Math.abs(t.deltaY)<4||(this._wheelAt=r,this.step(t.deltaY>0?1:-1))}_setSrc(t){this.img.getAttribute("src")!==t&&(this.el.classList.add("loading"),this.img.src=t)}_renderMeta(){let t=this.illust;this.title.textContent=t.title||"(untitled)",this.title.href=`/en/artworks/${t.id}`,this.user.textContent=t.userName,this.user.href=`/en/users/${t.userId}/artworks`,this.openLink.href=`/en/artworks/${t.id}`,this.heart.dataset.id=t.id,this.heart.classList.toggle("bookmarked",t.bookmarked),this.heart.classList.toggle("busy",!!t._busy),this.heart.setAttribute("aria-pressed",String(t.bookmarked))}_renderCounter(){let t=this.pages?.length??this.illust.pageCount;this.counter.textContent=`${this.page+1} / ${t}  -  work ${this.index+1} of ${this.grid.items.length}`}_preload(){let t=this.original?"original":"regular",r=[];this.pages[this.page+1]&&r.push(this.pages[this.page+1][t]),this.pages[this.page-1]&&r.push(this.pages[this.page-1][t]),this._preloads=r.map(a=>Object.assign(new Image,{src:a}));let n=this.grid.items[this.index+1];this.page>=this.pages.length-2&&n&&(this.original?A(n.id).then(a=>this._preloads.push(Object.assign(new Image,{src:a[0].original}))).catch(()=>{}):this._preloads.push(Object.assign(new Image,{src:R(n)})))}};var $t=2.4,Mt=3,at=class{constructor(t,r){this.route=t,this.hooks=r,this.feed=t.create(),this.items=[],this.byId=new Map,this.loading=!1,this.done=!1,this.error=null,this.retries=0,this.emptyStreak=0,this.visible=!1,this.destroyed=!1,this.selected=null,this.sentinelVisible=!0,this.root=E(`
      <div class="pu--root">
        <div class="pu--scroller">
          <div class="pu--masonry-grid"><div class="grid-sizer"></div></div>
          <div class="pu--sentinel"></div>
        </div>
      </div>
    `),this.scroller=this.root.querySelector(".pu--scroller"),this.container=this.root.querySelector(".pu--masonry-grid"),this.sentinel=this.root.querySelector(".pu--sentinel"),this.toolbar=It(this),this.root.prepend(this.toolbar.el),this.viewer=new st(this),this.root.appendChild(this.viewer.el),document.body.appendChild(this.root),this._applyCols(),this.masonry=new Rt.default(this.container,{itemSelector:".grid-item",columnWidth:".grid-sizer",percentPosition:!0,transitionDuration:0,stagger:0,resize:!1}),this._bindEvents(),this.updateStatus()}show(){this.visible=!0,this.root.hidden=!1,document.documentElement.classList.add("pu--active"),!this.items.length&&!this.loading&&this.loadMore()}hide(){this.visible=!1,this.viewer.close(),this.root.hidden=!0,document.documentElement.classList.remove("pu--active")}destroy(){this.destroyed=!0,this.hide(),clearTimeout(this.retryTimer),this.io.disconnect(),this.ro.disconnect(),this.offSettings(),this.masonry.destroy(),this.root.remove()}exit(){this.hooks.onExit()}navigate(t){this.hooks.onNavigate(t)}_bindEvents(){this.io=new IntersectionObserver(n=>{this.sentinelVisible=n[n.length-1].isIntersecting,this.sentinelVisible&&this.loadMore()},{root:this.scroller,rootMargin:"0px 0px 1600px 0px"}),this.io.observe(this.sentinel);let t=0,r=0;this.ro=new ResizeObserver(()=>{let n=this.scroller.clientWidth;!n||n===r||(r=n,cancelAnimationFrame(t),t=requestAnimationFrame(()=>{this._applyCols(),this.masonry.layout()}))}),this.ro.observe(this.scroller),this.offSettings=vt(n=>{if(n==="cols")this._applyCols(),this.masonry.layout();else if(n==="quality")for(let a of this.container.querySelectorAll(".grid-item:not(.grid-item-extra) .card-img img")){let s=this.byId.get(a.closest(".grid-item").dataset.id);s&&this._setImg(a,dt(s),s)}}),this.container.addEventListener("click",n=>this._onClick(n)),this.container.addEventListener("mousemove",n=>{if(!n.movementX&&!n.movementY)return;let a=n.target.closest(".grid-item");a&&this.select(a,!1)}),this.sentinel.addEventListener("click",n=>{n.target.closest(".pu--retry-feed")&&(this.retries=0,this.error=null,this.loadMore())})}_onClick(t){let r=t.target.closest(".grid-item");if(!r)return;if(t.target.closest(".pu-heart")){t.preventDefault(),this.bookmark(this.illustOf(r));return}if(t.target.closest(".pu-expand")){t.preventDefault(),this.toggleExpand(r);return}if(t.target.closest(".pu-retry-img")){t.preventDefault();let a=r.querySelector(".card-img img");r.classList.remove("broken"),a.src=a.dataset.src;return}t.target.closest(".card-img")&&t.button===0&&!t.ctrlKey&&!t.metaKey&&!t.shiftKey&&!t.altKey&&(t.preventDefault(),this.openViewerFor(r))}_applyCols(){let t=_.cols;if(!t){let r=this.scroller.clientWidth||window.innerWidth;t=Math.max(2,Math.min(8,Math.round(r/320)))}this.root.style.setProperty("--pu-cols",String(t))}async loadMore(){if(!(this.loading||this.done||this.destroyed||!this.visible)){clearTimeout(this.retryTimer),this.loading=!0,this.error=null,this.updateStatus();try{let t=await this.feed.next();if(this.destroyed)return;if(t===null)this.done=!0;else{let r=t.filter(n=>!this.byId.has(n.id));r.length?(this.emptyStreak=0,this.appendBatch(r)):++this.emptyStreak>=3&&(this.done=!0)}this.retries=0}catch(t){console.error("[pixivutils] feed load failed",t),this.error=t,++this.retries<=Mt?this.retryTimer=setTimeout(()=>this.loadMore(),1e3*2**this.retries):O(`Could not load more works: ${t.message}`,"error")}finally{this.loading=!1,this.destroyed||(this.updateStatus(),!this.error&&!this.done&&this.sentinelVisible&&requestAnimationFrame(()=>this.loadMore()))}}}appendBatch(t){let r=document.createDocumentFragment(),n=[];for(let a of t){this.items.push(a),this.byId.set(a.id,a);let s=this._createCard(a);n.push(s),r.appendChild(s)}this.container.appendChild(r),this.masonry.appended(n),this.toolbar.update()}updateStatus(){let t;this.loading?t='<span class="pu--spinner"></span> Loading...':this.error?t=this.retries<=Mt?`Could not load: ${z(this.error.message)}. Retrying...`:`Could not load: ${z(this.error.message)} <button type="button" class="pu--retry-feed">Retry</button>`:this.done?t=this.items.length?`End of feed (${this.items.length} works)`:"Nothing here.":t="",this.sentinel.innerHTML=t,this.toolbar.update()}_createCard(t){let r=t.pageCount>1,n=Math.min($t,t.height/t.width||1),a=`/en/artworks/${t.id}`,s=E(`
      <div class="grid-item" data-id="${t.id}">
        <div class="card">
          <a class="card-img" href="${a}" target="_blank" rel="noopener" style="aspect-ratio: 1 / ${n.toFixed(4)}">
            <img alt="" loading="lazy" decoding="async">
            <span class="card-broken">Image failed <button type="button" class="pu-retry-img">Retry</button></span>
          </a>
          ${r?`<button type="button" class="pu-expand" title="Expand pages inline (E)">${S.pages}<span>${t.pageCount}</span></button>`:""}
          ${t.r18?'<span class="card-r18">R-18</span>':""}
          <div class="grid-item-info">
            <button type="button" class="pu-heart${t.bookmarked?" bookmarked":""}" data-id="${t.id}"
              title="Bookmark (B)" aria-label="Bookmark" aria-pressed="${t.bookmarked}">${S.heart}</button>
            <div class="grid-item-text">
              <a class="grid-item-title" href="${a}" target="_blank" rel="noopener">${z(t.title)}</a>
              <a class="grid-item-user" href="/en/users/${t.userId}/artworks" target="_blank" rel="noopener">${z(t.userName)}</a>
            </div>
          </div>
        </div>
      </div>
    `);return this._setImg(s.querySelector("img"),dt(t),t),s}_setImg(t,r,n){t.closest(".grid-item")?.classList.remove("broken"),t.classList.remove("loaded"),t.dataset.src=r,t.onload=()=>t.classList.add("loaded"),t.onerror=()=>{let s=n&&R(n);s&&t.dataset.src!==s?(t.dataset.src=s,t.src=s):t.closest(".grid-item")?.classList.add("broken")},t.src=r}illustOf(t){return this.byId.get(t?.dataset.parentId||t?.dataset.id)}cardFor(t){return this.container.querySelector(`.grid-item[data-id="${t.id}"]`)}async toggleExpand(t){t.classList.contains("grid-item-extra")&&(t=this.cardFor(this.illustOf(t)));let r=this.illustOf(t);if(!(!r||r.pageCount<2||t.classList.contains("loading"))){if(t.classList.contains("expanded")){let n=[...this.container.querySelectorAll(`.grid-item-extra[data-parent-id="${r.id}"]`)];n.includes(this.selected)&&this.select(t),this.masonry.remove(n),t.classList.remove("expanded"),this.masonry.layout();return}t.classList.add("expanded","loading");try{let n=await A(r.id);if(this.destroyed||!t.isConnected)return;let a=document.createDocumentFragment();for(let s=1;s<n.length;s++){let l=n[s],u=Math.min($t*1.5,l.height/l.width||1),f=E(`
          <div class="grid-item grid-item-extra" data-parent-id="${r.id}" data-page="${s}">
            <div class="card">
              <a class="card-img" href="/en/artworks/${r.id}#${s+1}" target="_blank" rel="noopener" style="aspect-ratio: 1 / ${u.toFixed(4)}">
                <img alt="" loading="lazy" decoding="async">
                <span class="card-broken">Image failed <button type="button" class="pu-retry-img">Retry</button></span>
              </a>
              <span class="extra-page-label">${s+1} / ${n.length}</span>
            </div>
          </div>
        `);this._setImg(f.querySelector("img"),l.regular,null),a.appendChild(f)}t.after(a),this.masonry.reloadItems(),this.masonry.layout()}catch(n){t.classList.remove("expanded"),O(`Could not load pages: ${n.message}`,"error")}finally{t.classList.remove("loading")}}}async bookmark(t){if(!t||t._busy)return;t._busy=!0;let r=t.bookmarked;this._renderHearts(t,!r,!0);try{await xt(t)}catch(n){t.bookmarked=r,O(`Bookmark failed: ${n.message}`,"error")}finally{t._busy=!1,this._renderHearts(t,t.bookmarked,!1)}}_renderHearts(t,r,n){let a=this.root.querySelectorAll(`.pu-heart[data-id="${t.id}"]`);for(let s of a)s.classList.toggle("bookmarked",r),s.classList.toggle("busy",n),s.setAttribute("aria-pressed",String(r))}select(t,r=!0){this.selected!==t&&(this.selected?.classList.remove("selected"),this.selected=t,t&&(t.classList.add("selected"),r&&t.scrollIntoView({block:"nearest"})))}current(){return this.selected?.isConnected?this.selected:null}openViewerFor(t){let r=this.illustOf(t);r&&(this.select(t,!1),this.viewer.open(this.items.indexOf(r),Number(t.dataset.page||0)))}};function he(e){return!!e&&(e.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName))}function Pt(e){document.addEventListener("keydown",t=>{if(t.ctrlKey||t.metaKey||t.altKey||he(t.target)||(t.key==="Enter"||t.key===" ")&&t.target.closest?.("button, a, summary"))return;fe(e,t)&&(t.preventDefault(),t.stopPropagation())},!0)}function fe(e,t){if(Ot())return t.key==="Escape"||t.key==="?"?(W(!1),!0):!1;let r=e.getGrid();return(t.key==="g"||t.key==="G")&&e.canToggle()?(e.toggleGrid(),!0):r?.visible?t.key==="?"?(W(!0),!0):r.viewer.isOpen?r.viewer.handleKey(t):ge(r,t):!1}function ge(e,t){let r=e.current();switch(t.key){case"ArrowUp":case"ArrowDown":case"ArrowLeft":case"ArrowRight":return e.select(r?me(e,r,t.key)||r:pt(e)),!0;case"j":case"J":return e.select(r?Wt(r,1)||r:pt(e)),!0;case"k":case"K":return e.select(r?Wt(r,-1)||r:pt(e)),!0}if(!r)return!1;switch(t.key){case"Enter":case" ":return e.openViewerFor(r),!0;case"b":case"B":return e.bookmark(e.illustOf(r)),!0;case"e":case"E":return e.toggleExpand(r),!0;case"o":case"O":{let n=e.illustOf(r);return n&&window.open(`/en/artworks/${n.id}`,"_blank","noopener"),!0}}return!1}function pt(e){return e.container.querySelector(".grid-item")}function Wt(e,t){let r=t>0?e.nextElementSibling:e.previousElementSibling;for(;r&&!r.classList.contains("grid-item");)r=t>0?r.nextElementSibling:r.previousElementSibling;return r}function me(e,t,r){let n=u=>{let f=u.offsetLeft,g=u.offsetTop,h=u.offsetWidth,y=u.offsetHeight;return{x:f,y:g,w:h,h:y,cx:f+h/2,cy:g+y/2}},a=n(t),s=null,l=1/0;for(let u of e.container.querySelectorAll(".grid-item")){if(u===t)continue;let f=n(u),g;if(r==="ArrowDown"||r==="ArrowUp"){if(Math.abs(f.cx-a.cx)>a.w/2)continue;let h=r==="ArrowDown"?f.y-a.y:a.y-f.y;if(h<=0)continue;g=h}else{let h=r==="ArrowRight"?f.cx-a.cx:a.cx-f.cx;if(h<a.w/2)continue;g=Math.round(h/a.w)*1e6+Math.abs(f.cy-a.cy)}g<l&&(l=g,s=u)}return s}var ve=`html.pu--active {
  overflow: hidden !important;
}
html.pu--active body > *:not(.pu--root):not(.pu--toasts):not(.pu--help) {
  display: none !important;
}

.pu--root,
.pu--fab,
.pu--toasts,
.pu--help {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif;
  color-scheme: dark;
  box-sizing: border-box;
}
.pu--root *,
.pu--root *::before,
.pu--root *::after,
.pu--fab *,
.pu--fab *::before,
.pu--fab *::after,
.pu--toasts *,
.pu--toasts *::before,
.pu--toasts *::after,
.pu--help *,
.pu--help *::before,
.pu--help *::after {
  box-sizing: inherit;
}

.pu--root {
  --pu-cols: 5;
  position: fixed !important;
  inset: 0;
  z-index: 99990;
  display: flex;
  flex-direction: column;
  background: #0a0a0a;
  color: #e0e0e0;
}
.pu--root[hidden] {
  display: none !important;
}

/* ---------------------------------------------------------------- controls */
.pu--btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid #2c2c2c;
  border-radius: 6px;
  background: #222;
  color: #e0e0e0;
  font: 500 13px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif;
  text-decoration: none;
  cursor: pointer;
  list-style: none;
  user-select: none;
}
.pu--btn:hover {
  background: #2e2e2e;
}
.pu--btn:focus-visible {
  outline: 2px solid #0096fa;
  outline-offset: 1px;
}
.pu--btn.on {
  background: rgba(0, 150, 250, 0.2);
  border-color: #0096fa;
  color: #58a6ff;
}
.pu--btn::-webkit-details-marker {
  display: none;
}

.pu--select {
  height: 30px;
  padding: 0 8px;
  border: 1px solid #2c2c2c;
  border-radius: 6px;
  background: #222;
  color: #e0e0e0;
  font: 13px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif;
  cursor: pointer;
}

.pu--field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #8a8a8a;
}

.pu--check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
}

.pu--spacer {
  flex: 1;
}

.pu--spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255, 255, 255, 0.2);
  border-top-color: #58a6ff;
  border-radius: 50%;
  animation: pu-spin 0.7s linear infinite;
  vertical-align: -2px;
}

@keyframes pu-spin {
  to {
    transform: rotate(360deg);
  }
}
/* ----------------------------------------------------------------- toolbar */
.pu--toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  background: #111;
  border-bottom: 1px solid #2c2c2c;
}
.pu--toolbar .pu-feed {
  max-width: 260px;
}
.pu--toolbar .pu--status {
  font-size: 12px;
  color: #8a8a8a;
  white-space: nowrap;
}
.pu--toolbar .pu-help {
  width: 30px;
  justify-content: center;
  padding: 0;
}

.pu--settings {
  position: relative;
}
.pu--settings[open] > summary {
  border-color: #0096fa;
}

.pu--settings-panel {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 300px;
  padding: 14px;
  background: #161616;
  border: 1px solid #2c2c2c;
  border-radius: 8px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
}
.pu--settings-panel .pu--field {
  justify-content: space-between;
  color: #e0e0e0;
  font-size: 13px;
}

/* -------------------------------------------------------------------- grid */
.pu--scroller {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 5px;
}

.pu--masonry-grid {
  width: 100%;
}

.grid-sizer,
.pu--masonry-grid .grid-item {
  width: calc(100% / var(--pu-cols));
}

.pu--masonry-grid .grid-item {
  padding: 5px;
}
.pu--masonry-grid .grid-item .card {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: 8px;
  overflow: hidden;
  background: #181818;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}
.pu--masonry-grid .grid-item:hover .card {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.6);
}
.pu--masonry-grid .grid-item.selected .card {
  outline: 2px solid #0096fa;
  outline-offset: 2px;
}
.pu--masonry-grid .grid-item.expanded .card {
  box-shadow: 0 0 0 2px rgba(231, 76, 60, 0.8);
}
.pu--masonry-grid .grid-item.loading .card {
  opacity: 0.7;
}
.pu--masonry-grid .grid-item .card-img {
  position: relative;
  display: block;
  width: 100%;
  overflow: hidden;
  cursor: zoom-in;
  background: linear-gradient(100deg, #1b1b1b 30%, #262626 50%, #1b1b1b 70%) 0 0/300% 100%;
  animation: pu-shimmer 1.3s linear infinite;
}
.pu--masonry-grid .grid-item .card-img img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.2s;
}
.pu--masonry-grid .grid-item .card-img img.loaded {
  opacity: 1;
}
.pu--masonry-grid .grid-item .card-broken {
  position: absolute;
  inset: 0;
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 12px;
  color: #8a8a8a;
  background: #161616;
}
.pu--masonry-grid .grid-item .card-broken button {
  padding: 4px 10px;
  border: 1px solid #2c2c2c;
  border-radius: 6px;
  background: #222;
  color: #e0e0e0;
  cursor: pointer;
}
.pu--masonry-grid .grid-item.broken .card-img {
  animation: none;
}
.pu--masonry-grid .grid-item.broken .card-img .card-broken {
  display: flex;
}
.pu--masonry-grid .grid-item .pu-expand {
  position: absolute;
  top: 6px;
  right: 6px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: none;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font: 700 11px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif;
  cursor: pointer;
}
.pu--masonry-grid .grid-item .pu-expand:hover {
  background: #0096fa;
}
.pu--masonry-grid .grid-item.expanded .pu-expand {
  background: #e74c3c;
}
.pu--masonry-grid .grid-item .card-r18 {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 6px;
  border-radius: 4px;
  background: #ff4060;
  color: #fff;
  font: 700 10px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif;
  pointer-events: none;
}
.pu--masonry-grid .grid-item .grid-item-info {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  min-height: 44px;
}
.pu--masonry-grid .grid-item .grid-item-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pu--masonry-grid .grid-item .grid-item-title,
.pu--masonry-grid .grid-item .grid-item-user {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-decoration: none;
  line-height: 1.35;
}
.pu--masonry-grid .grid-item .grid-item-title:hover,
.pu--masonry-grid .grid-item .grid-item-user:hover {
  color: #58a6ff;
}
.pu--masonry-grid .grid-item .grid-item-title {
  color: #e0e0e0;
  font-size: 13px;
  font-weight: 500;
}
.pu--masonry-grid .grid-item .grid-item-user {
  color: #8a8a8a;
  font-size: 11px;
}
.pu--masonry-grid .grid-item.grid-item-extra .extra-page-label {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 2px 8px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  pointer-events: none;
}

@keyframes pu-shimmer {
  to {
    background-position: -300% 0;
  }
}
.pu-heart {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: none;
  cursor: pointer;
  transition: background 0.15s;
}
.pu-heart svg {
  fill: #555;
  transition: fill 0.15s, transform 0.15s;
}
.pu-heart:hover {
  background: rgba(255, 255, 255, 0.08);
}
.pu-heart:hover svg {
  fill: #e74c3c;
}
.pu-heart.bookmarked svg {
  fill: #e74c3c;
}
.pu-heart.busy {
  opacity: 0.5;
  pointer-events: none;
}
.pu-heart.busy svg {
  transform: scale(0.85);
}

.pu--sentinel {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 80px;
  font-size: 13px;
  color: #8a8a8a;
}
.pu--sentinel button {
  padding: 4px 12px;
  border: 1px solid #2c2c2c;
  border-radius: 6px;
  background: #222;
  color: #e0e0e0;
  cursor: pointer;
}

/* ------------------------------------------------------------------ viewer */
.pu--viewer {
  position: absolute;
  inset: 0;
  z-index: 5;
  background: rgba(0, 0, 0, 0.96);
}
.pu--viewer[hidden] {
  display: none;
}
.pu--viewer .pu--viewer-stage {
  position: absolute;
  inset: 0 0 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.pu--viewer .pu--viewer-img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  user-select: none;
}
.pu--viewer.fit-width .pu--viewer-stage {
  display: block;
  overflow-y: auto;
}
.pu--viewer.fit-width .pu--viewer-img {
  display: block;
  width: 100%;
  max-height: none;
}
.pu--viewer .pu--viewer-spinner {
  position: absolute;
  top: 16px;
  left: 50%;
  width: 22px;
  height: 22px;
  margin-left: -11px;
  display: none;
}
.pu--viewer.loading .pu--viewer-spinner {
  display: block;
}
.pu--viewer .pu--viewer-nav {
  position: absolute;
  top: 0;
  bottom: 52px;
  width: 12%;
  min-width: 56px;
  display: flex;
  align-items: center;
  padding: 0 16px;
  border: none;
  background: transparent;
  color: #fff;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.15s;
}
.pu--viewer .pu--viewer-nav svg {
  width: 36px;
  height: 36px;
  filter: drop-shadow(0 1px 3px #000);
}
.pu--viewer .pu--viewer-nav:hover {
  opacity: 0.9;
}
.pu--viewer .pu--viewer-nav.prev {
  left: 0;
}
.pu--viewer .pu--viewer-nav.next {
  right: 0;
  justify-content: flex-end;
}
.pu--viewer .pu--viewer-nav.next svg {
  transform: scaleX(-1);
}
.pu--viewer .pu--viewer-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 52px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  background: #111;
  border-top: 1px solid #2c2c2c;
}
.pu--viewer .pu--viewer-counter {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: #8a8a8a;
  white-space: pre;
}
.pu--viewer .pu--viewer-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.pu--viewer .pu--viewer-meta a {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-decoration: none;
}
.pu--viewer .pu--viewer-meta a:hover {
  color: #58a6ff;
}
.pu--viewer .pu--viewer-title {
  color: #e0e0e0;
  font-size: 13px;
  font-weight: 600;
}
.pu--viewer .pu--viewer-user {
  color: #8a8a8a;
  font-size: 12px;
}
.pu--viewer .pu-heart {
  border: 1px solid #2c2c2c;
  border-radius: 6px;
  background: #222;
}

/* --------------------------------------------------------- fab, toast, help */
.pu--fab {
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 99980;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 16px;
  border: none;
  border-radius: 20px;
  background: #0096fa;
  color: #fff;
  font: 600 13px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans JP", sans-serif;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
  cursor: pointer;
}
.pu--fab:hover {
  background: #0a84dc;
}
.pu--fab[hidden] {
  display: none;
}

.pu--toasts {
  position: fixed;
  left: 50%;
  bottom: 70px;
  z-index: 99999;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;
}

.pu--toast {
  max-width: 480px;
  padding: 8px 14px;
  border-radius: 6px;
  background: #222;
  border: 1px solid #2c2c2c;
  color: #e0e0e0;
  font-size: 13px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
  animation: pu-toast-in 0.18s ease-out;
  transition: opacity 0.25s, transform 0.25s;
}
.pu--toast.error {
  border-color: rgba(231, 76, 60, 0.7);
  background: #2a1414;
}
.pu--toast.out {
  opacity: 0;
  transform: translateY(6px);
}

@keyframes pu-toast-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
.pu--help {
  position: fixed;
  inset: 0;
  z-index: 99998;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
}
.pu--help .pu--help-card {
  width: min(520px, 92vw);
  max-height: 86vh;
  overflow: auto;
  padding: 18px 22px;
  border: 1px solid #2c2c2c;
  border-radius: 10px;
  background: #151515;
  color: #e0e0e0;
}
.pu--help h2 {
  margin: 0 0 8px;
  font-size: 16px;
}
.pu--help h3 {
  margin: 14px 0 6px;
  font-size: 12px;
  color: #8a8a8a;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.pu--help dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 14px;
  margin: 0;
  font-size: 13px;
}
.pu--help dt,
.pu--help dd {
  margin: 0;
}
.pu--help kbd {
  padding: 1px 6px;
  border: 1px solid #2c2c2c;
  border-radius: 4px;
  background: #222;
  font: 12px ui-monospace, Consolas, monospace;
}

/* ---------------------------------------------------------- reduced motion */
@media (prefers-reduced-motion: reduce) {
  .pu--masonry-grid .grid-item .card {
    transition: none;
  }
  .pu--masonry-grid .grid-item:hover .card {
    transform: none;
  }
  .pu--masonry-grid .grid-item .card-img {
    animation: none;
  }
  .pu--toast {
    animation: none;
    transition: none;
  }
}`;document.head.appendChild(document.createElement("style")).appendChild(document.createTextNode(ve));var Ht=typeof unsafeWindow<"u"?unsafeWindow:window,T=null,Bt="",At=!1,P=E(`<button type="button" class="pu--fab" title="Open grid view (G)" hidden>${S.grid}<span>Grid</span></button>`);P.addEventListener("click",()=>qt());function D(){if(location.href===Bt)return;Bt=location.href;let e=J();if(!e){T?.destroy(),T=null,P.hidden=!0;return}if(T?.route.key===e.key)return;let t=!!T?.visible;T?.destroy(),T=null,t||e.auto||_.autoOpenExtra?Ft(e):Nt()}function Ft(e){T??=new at(e,{onExit:Dt,onNavigate:ye}),T.show(),P.hidden=!0}function Dt(){if(At){location.reload();return}T?.hide(),Nt()}function Nt(){P.isConnected||document.body.appendChild(P),P.hidden=!1}function qt(){if(T?.visible)Dt();else{let e=J();e&&Ft(e)}}function ye(e){At=!0,Ht.history.pushState({pu:!0},"",e),D()}function be(){let e=Ht.history;for(let t of["pushState","replaceState"]){let r=e[t];try{e[t]=function(...n){let a=r.apply(this,n);return setTimeout(D,0),a}}catch{}}window.addEventListener("popstate",()=>D()),setInterval(D,800)}function xe(){be(),Pt({getGrid:()=>T,canToggle:()=>!!J(),toggleGrid:qt}),D()}xe();})();
/*! Bundled license information:

get-size/get-size.js:
  (*!
   * getSize v2.0.3
   * measure size of elements
   * MIT license
   *)

outlayer/outlayer.js:
  (*!
   * Outlayer v2.1.1
   * the brains and guts of a layout library
   * MIT license
   *)

masonry-layout/masonry.js:
  (*!
   * Masonry v4.2.2
   * Cascading grid layout library
   * https://masonry.desandro.com
   * MIT License
   * by David DeSandro
   *)
*/
