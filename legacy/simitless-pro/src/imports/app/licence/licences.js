export default DataLicences  = [
  {
    code: "publicdomain",
    by: true, nc: false, nd: false, sa: false, df: true,
    mperm:["opendata","ccby", "ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:["cc0"], pperm:[],
  },
  {
    code: "opendata",
    by: true, nc: false, nd: false, sa: false, df: true,
    mperm:["ccby", "ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:["ccby"], pperm:["cc0"],
  },
  {
    code: "cc0",
  	by: false, nc: false, nd: false, sa: false, df: true,
  	mperm:["ccby", "ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:["publicdomain"], pperm:[],
  },
  {
    code: "ccby",
	  by: true, nc: false, nd: false, sa: false, df: true,
	  mperm:["ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:["publicdomain"], pperm:["cc0"],
  },
  {
    code: "ccbync",
	  by: true, nc: true, nd: false, sa: false, df: true,
	  mperm:["ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:[], pperm:["ccby", "cc0", "opendata"],
  },
  {
    code: "ccbyncnd",
  	by: true, nc: true, nd: true, sa: false, df: true,
  	mperm:["ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:[], pperm:["ccby", "cc0", "ccbync", "opendata"]  },
  {
    code: "ccbynd",
	  by: true, nc: false, nd: true, sa: false, df: true,
	  mperm:["ccby", "ccbync","ccbyncnd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:[], pperm:["ccby", "opendata", "cc0"],
  },
  {
    code: "ccbyncsa",
	  by: true, nc: true, nd: false, sa: true, df: true,
	  mperm:["ccby", "ccbync","ccbyncnd", "ccbynd", "ccbysa", "gnudfl", "freeart", "sdlnc"], compat:["cc0"], pperm:["ccby", "opendata", "cc0"],
  },
  {
    code: "ccbysa",
    by: true, nc: false, nd: false, sa: true, df: true,
    mperm:["ccby", "ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "gnudfl", "freeart", "sdlnc"], compat:["cc0"], pperm:["ccby", "opendata", "cc0"],
  },
  {
    code: "gnufdl",
	  by: true, nc: false, nd: false, sa: true, df: true,
	  mperm:["ccby", "ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "freeart", "sdlnc"], compat:["ccbysa", "freeart"], pperm:["ccby", "opendata", "cc0"],
  },
  {
    code: "freeart",
    by: true, nc: false, nd: false, sa: true, df: true,
    mperm:["ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "sdlnc"], compat:["gnufdl", "ccbysa"], pperm:["ccby", "opendata", "cc0"],
  },
  {
    code: "sdl",
    by: true, nc: false, nd: true, sa: false, df: false,
    mperm:["sdlnc"], compat:[], pperm:["ccby", "ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart"],
  },
  {
    code: "sdlnc",
    by: true, nc: true, nd: false, sa: false, df: false,
    mperm:[], compat:[], pperm:["ccby", "ccbync","ccbyncnd", "ccbynd", "ccbyncsa", "ccbysa", "gnudfl", "freeart", "sdl"],
  },
];
