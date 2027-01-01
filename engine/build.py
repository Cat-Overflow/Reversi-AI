"""Build a standalone WebAssembly search kernel, with no toolchain dependencies."""
from pathlib import Path
import sys,struct
sys.path.insert(0,'training')
from patterns import make
def leb(n,signed=False):
    lo=n&127
    n>>=7
    if (not signed and n==0) or (signed and n==-(lo>>6)):return bytes([lo])
    return bytes([lo|128])+leb(n,signed)
def chunk(s):return leb(len(s))+s
def vec(v):return leb(len(v))+b''.join(v)
def section(i,s):return bytes([i])+chunk(s)
T={'i':127,'l':126,'v':64}
funcs=[]
def fun(name,params,ret,local,body):
    funcs.append((name,params.split(),ret,local.split(),body))
def compile_module():
    names=['tick']+[f[0] for f in funcs]
    ops={'end':11,'else':5,'loop':[3,64],'if':[4,64],'ifi':[4,127],'ifl':[4,126],'block':[2,64],
        'ret':15,'sel':27,'drop':26,'br0':[12,0],'br1':[12,1],'br2':[12,2],'bn0':[13,0],'bn1':[13,1],
        'z':69,'eq':70,'ne':71,'lt':72,'gt':74,'le':76,'ge':78,'Z':80,'EQ':81,'NE':82,
        '+':106,'-':107,'*':108,'&':113,'|':114,'^':115,'<<':116,'>>':118,
        'ctz':122,'pc':123,'ADD':124,'SUB':125,'MUL':126,'AND':131,'OR':132,'XOR':133,'SHL':134,'SHR':136,
        'wrap':167,'long':173}
    def signature(p,r):
        return b'\x60'+vec([bytes([T[x[0]]]) for x in p])+vec([bytes([T[r]])] if r else [])
    types=[signature([],None)]
    codes=[]
    for name,p,r,locals_,source in funcs:
        types.append(signature(p,r))
        loc=[v[1:] for v in p+locals_]
        code=vec([bytes([1,T[x[0]]]) for x in locals_])
        for w in source.split():
            if w in ops:
                a=ops[w];code+=bytes(a if type(a)==list else [a])
            elif w.startswith('@'):code+=bytes([16,names.index(w[1:])])
            elif w[0] in '=$!':code+=bytes([{'=':33,'$':32,'!':34}[w[0]],loc.index(w[1:])])
            elif ':' in w:
                cmd,o=w.split(':')
                num,align={'ld':(40,2),'ldl':(41,3),'ldh':(46,1),'ldu':(47,1),'ld8':(44,0),'st':(54,2),'stl':(55,3)}[cmd]
                code+=bytes([num,align])+leb(int(o))
            elif w.startswith('#'):
                n=int(w[1:])%(2**64)
                code+=b'\x42'+leb(n-(2**64 if n>=2**63 else 0),True)
            else:code+=b'\x41'+leb(int(w),True)
        codes.append(chunk(code+b'\x0b'))
    return (b'\0asm\1\0\0\0'+section(1,vec(types))+section(2,vec([b'\x03env\x04tick\0\0']))+
        section(3,vec([leb(i+1) for i in range(len(funcs))]))+section(5,vec([b'\0'+leb(546)]))+
        section(7,vec([chunk(x.encode())+bytes([0,names.index(x)]) for x in names[1:]]+[b'\x06memory\x02\x00']))+
        section(10,vec(codes))+section(11,vec([b'\0\x41'+leb(1024,True)+b'\x0b'+chunk(tables)])))
def shift(s,d):return f'{s} #{abs(d)} '+('SHL' if d>0 else 'SHR') if d else s
def merge(a,op='OR'):return a[0]+''.join(' '+x+' '+op for x in a[1:])
inner=0x7e7e7e7e7e7e7e7e
corners=0x8100000000000081
edge=0xff818181818181ff
def lines(rev):
    code=f'$o #{inner} AND =mid #0 =all '
    for d in [1,-1,7,-7,8,-8,9,-9]:
        m='$o' if abs(d)==8 else '$mid'
        code+=f"""{shift('$x' if rev else '$p',d)} {m} AND =t
          {shift('$t',d)} {m} AND $t OR =t
          {shift(m,d)} {m} AND =v
          {shift('$t',2*d)} $v AND $t OR =t
          {shift('$t',2*d)} $v AND $t OR =t
          $all """
        if rev:code+=f"#0 $t {shift('$t',d)} $p AND Z sel "
        else:code+=shift('$t',d)+' '
        code+='OR =all '
    return code+('$all' if rev else '$all $p $o OR #-1 XOR AND')
fun('moves','lp lo','l','lt lv lmid lall',lines(False))
fun('flips','lp lo lx','l','lt lv lmid lall',lines(True))
fun('adj','lx','l','ly',f'$x #1 SHL #{0xfefefefefefefefe} AND $x #1 SHR #{0x7f7f7f7f7f7f7f7f} AND OR !y $x OR #8 SHL $x $y OR #8 SHR OR $y OR')
tables=b''
lookup={}
def table(key,vals):
    global tables
    if key not in lookup:
        lookup[key]=1024+len(tables)
        tables+=b''.join(struct.pack('<H',k) for k in vals)
    return lookup[key]
def ternary(t,b):
    # Gather each line with a multiply where possible, otherwise use disjoint shifts.
    order=sorted(t)
    n=len(t)
    key=tuple(t.index(i) for i in order)
    at=table(key,[sum(((j>>i)&1)*3**k for i,k in enumerate(key)) for j in range(1<<n)])
    mask=sum(1<<i for i in t)
    magic=sum(1<<(63-i-k) for i,k in enumerate(reversed(order)))
    if all((((1<<i)*magic)&((1<<64)-1))>>(64-n)==1<<j for j,i in enumerate(order)):
        ex=f'{b} #{mask} AND #{magic} MUL #{64-n} SHR'
    else:
        groups={}
        for i,k in enumerate(order):groups[k-i]=groups.get(k-i,0)|(1<<k)
        ex=merge([shift(b+' #'+str(m)+' AND',-d) for d,m in groups.items()])
    return f'{ex} wrap 1 << ldu:{at}'
starts=[16]
for n in [8,8,8,8,5,6,7,8,9,8,10]:starts.append(starts[-1]+3**n)
def evaluation():
    code=f"""$o $p @moves =n $p $o OR #-1 XOR =em
    $em #{corners} AND @adj =dang
    65536 $e 12 gt $e 20 gt + $e 28 gt + $e 36 gt + $e 44 gt + {starts[-1]*2} * + =base
    """
    def diff(mask,p='$p',o='$o'):
        return f'{p} {mask} AND pc {o} {mask} AND pc SUB wrap'
    vals=['1','$m pc $n pc SUB wrap',diff('$em','$o @adj','$p @adj'),diff('$em @adj'),diff('#'+str(corners)),diff('#'+str(corners),'$m','$n'),diff(f'$dang #{0x0042000000004200} AND'),diff(f'$dang #{edge} AND'),diff('#'+str(edge)),'$p pc $o pc SUB wrap','1 -1 $e 1 & sel']
    bonus={1:' 91 +',2:' 54 +',5:' 340 +',6:' -180 +',7:' -90 +'}
    code+=merge([f'$base ldh:{i*2}'+bonus.get(i,'')+' '+s+' *' for i,s in enumerate(vals)],'+')
    for group,t in make():
        code+=f" $base {ternary(t,'$p')} {ternary(t,'$o')} 2 * + 2 * + ldh:{starts[group]*2} +"
    return code
fun('evaluate','lp lo lm ie','i','ln lem ldang ibase',evaluation())
fun('outcome','lp lo','i','iv','$p pc $o pc SUB wrap !v 128 * 20000 $v 0 gt * + 20000 $v 0 lt * -')
fun('hash','lp lo','i','lh',f'$p #{0x9e3779b97f4a7c15} MUL $o #{0xc6a4a7935bd1e995} MUL XOR !h $h #32 SHR XOR wrap 1048575 & 5 << 2097152 +')
# Each empty count has one scratch frame. Passes do not create move lists.
# Hash entry layout: player, opponent, move, value, depth with bound bits.
fun('search','lp lo ie id ia ib ipass','i',
    'lm lx lf lq lr lfirst idem ih iv ibest lbestx iold iflag ibase iend ij ik iscore itop iptr itmp lreply', f"""
0 0 ld:0 1 + !tmp st:0
$tmp 8191 & z if @tick end
$e z if $p $o @outcome ret end
$p $o @moves !m Z if
    $pass if $p $o @outcome ret end
    0 $o $p $e $d 0 $b - 0 $a - 1 @search - ret
end
$d z if $p $o $m $e @evaluate ret end
$e 1 eq if
    $p $o $m @flips =f
    $p $m OR $f OR $o $f XOR @outcome ret
end
$a =old
$d 2 ge if
    $p $o @hash =h
    $h ldl:0 $p EQ $h ldl:8 $o EQ & if
        $h ldl:16 =first
        $h ld:28 !flag 255 & $d ge if
            $h ld:24 =v
            $flag 768 & z
            $flag 256 & z z $v $a le & |
            $flag 512 & z z $v $b ge & |
            if $v ret end
        end
    end
end
-1000000 =best
$e 10 << 1600000 + !base =end
$d 2 ge if
    loop
        $m #0 $m SUB AND =x
        $m $x XOR =m
        $p $o $x @flips =f
        $o $f XOR =q $p $f OR $x OR =r
        $q $r @moves =reply
        $reply pc wrap -32 * $reply #{corners} AND pc wrap 190 * -
        $x $first EQ 50000 * +
        $x #{corners} AND Z z 1200 * +
        $x #{0x0042000000004200} AND Z z 100 * -
        $x #{edge} AND Z z 25 * +
        $reply Z 500 * + =score
        $e 15 le if
            $score $p $o OR 256 $x ctz wrap 3 << + ldl:0 AND pc wrap 1 & 60 * + =score
        end
        $d 5 ge $e 12 gt & if
            $score $r @adj $q $r OR #-1 XOR AND pc wrap 7 * - =score
        end
        $end $x stl:0
        $end $score st:8
        $end 16 + =end
        $m Z z bn0
    end
end
block loop
    $d 2 ge if
        $base !ptr !j ld:8 =top
        block loop
            $j 16 + !j $end ge bn1
            $j ld:8 !score $top gt if $score =top $j =ptr end
            br0
        end end
        $ptr ldl:0 =x
        $ptr $base ldl:0 stl:0
        $ptr $base ld:8 st:8
        $base 16 + =base
    else
        $m #0 $m SUB AND =x $m $x XOR =m
    end
    $p $o $x @flips =f $o $f XOR =q $p $f OR $x OR =r
    $best -1000000 ne $b $a - 1 gt & $d 2 gt & if
        0 $q $r $e 1 - $d 1 - -1 $a - 0 $a - 0 @search - =v
        $v $a gt $v $b lt & if
            0 $q $r $e 1 - $d 1 - 0 $b - 0 $a - 0 @search - =v
        end
    else
        0 $q $r $e 1 - $d 1 - 0 $b - 0 $a - 0 @search - =v
    end
    $v $best gt if $v =best $x =bestx end
    $v $a gt if $v =a end
    $a $b ge bn1
    $m Z z $base $end lt | bn0
end end
$d 2 ge if
    $h $p stl:0 $h $o stl:8 $h $bestx stl:16
    $h $best st:24
    $h $d $best $old le 256 * + $best $b ge 512 * + st:28
end
$best
""")
fun('best','lp lo','l','ih',"""$p $o @hash =h
$h ldl:0 $p EQ $h ldl:8 $o EQ & ifl $h ldl:16 else #0 end""")
assert len(tables)<64000
Path('dist/reversi.wasm').write_bytes(compile_module())
