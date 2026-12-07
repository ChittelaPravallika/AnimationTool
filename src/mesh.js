// Regular grid mesh foundation; coordinates are in attachment-local pixels.
export function gridMesh(width,height,columns=8,rows=8){
 if(![width,height].every(n=>Number.isFinite(n)&&n>0)||![columns,rows].every(n=>Number.isInteger(n)&&n>=1&&n<=64))throw Error('Invalid mesh dimensions');
 const vertices=[],uvs=[],indices=[];
 for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++){vertices.push([width*x/columns,height*(y/rows-.5)]);uvs.push([x/columns,y/rows]);}
 for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){const a=y*(columns+1)+x,c=a+columns+1;indices.push(a,a+1,c+1,a,c+1,c);}
 return {vertices,uvs,indices};
}
export function transformPoint(m,p){return [m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];}
export function inverse(m){const d=m[0]*m[3]-m[1]*m[2];if(Math.abs(d)<1e-12)throw Error('Singular matrix');return [m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];}
export function skinPoint(p,influences,bind,current){let x=0,y=0,total=0;for(const {bone,weight} of influences){if(!Number.isFinite(weight)||weight<0)throw Error('Invalid weight');const q=transformPoint(current.get(bone),transformPoint(inverse(bind.get(bone)),p));x+=q[0]*weight;y+=q[1]*weight;total+=weight;}if(total<=0)throw Error('Missing weights');return [x/total,y/total];}
