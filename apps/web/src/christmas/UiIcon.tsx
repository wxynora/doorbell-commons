const paths = {
  left: "M15.5 4.5 8 12l7.5 7.5",
  right: "M8.5 4.5 16 12l-7.5 7.5",
  next: "M3 12h17m-7-7 7 7-7 7",
  up: "m5 15 7-7 7 7",
  down: "m5 9 7 7 7-7",
  refresh: "M20 10a8.2 8.2 0 1 0-.8 6M20 4v6h-6",
  close: "M5.5 5.5l13 13m0-13-13 13",
  check: "m4 12 5 5L20 6",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v2q0 3 3 3h10q3 0 3-3v-2",
  star: "M12 2 15 8.6l7 1-5.1 5 1.2 7L12 18l-6.1 3.6 1.2-7-5.1-5 7-1Z",
  shine: "M12 1Q14 10 23 12 14 14 12 23 10 14 1 12 10 10 12 1Z",
  heart: "M12 21C-8 9 6-2 12 6c6-8 20 3 0 15Z",
};
export function UiIcon({name,size=20}:{name:keyof typeof paths;size?:number}){
  const solid=name==="star"||name==="shine"||name==="heart";
  return <svg aria-hidden="true" viewBox="0 0 24 24" style={{width:size,height:size,verticalAlign:"middle"}}>
    <path d={paths[name]} fill={solid?"currentColor":"none"} stroke={solid?"none":"currentColor"}
      strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
